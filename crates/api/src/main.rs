use std::sync::Arc;

use api::{AppState, auth::Verifier, config::Config, pool, realtime::MemoryRealtime, router};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // local runs read crates/api/.env from any working directory; release
    // builds (deploys) see only the real environment. Set variables win.
    #[cfg(debug_assertions)]
    match dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/.env")) {
        // a bad line stops the load midway: say so, instead of "X is not set" later.
        // Never echo the line: it may be a pasted key
        Err(dotenvy::Error::LineParse(_, at)) => {
            eprintln!("api: crates/api/.env: a line is not NAME=value (stopped at character {at})")
        }
        Err(e) if !e.not_found() => eprintln!("api: crates/api/.env: {e}"),
        _ => {}
    }

    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| "api=info,tower_http=info".into()),
        )
        .init();

    let config = match Config::from_env() {
        Ok(config) => config,
        Err(e) => {
            // a readable line for whoever is starting the server, not a Debug dump
            eprintln!("api: {e}");
            std::process::exit(1);
        }
    };
    let db = pool(&config.database_url)?;
    // the schema must match the code before the first request; a database that
    // is down here stops the boot, and the host's restart policy tries again
    if let Err(e) = sqlx::migrate!().run(&db).await {
        eprintln!("api: migrations failed: {e}");
        std::process::exit(1);
    }
    if config.signup_allowlist.is_none() {
        tracing::warn!("SIGNUP_ALLOWLIST is not set: anyone who signs in can create a workspace");
    }
    let state = AppState {
        db,
        keys: Arc::new(config.keys),
        auth: Arc::new(Verifier::new(config.auth)),
        signup_allowlist: config.signup_allowlist.map(Arc::new),
        realtime: Arc::new(MemoryRealtime::default()),
    };

    let listener = tokio::net::TcpListener::bind(config.addr).await?;
    tracing::info!(addr = %config.addr, "api listening");
    axum::serve(listener, router(state))
        .with_graceful_shutdown(shutdown())
        .await?;
    Ok(())
}

/// Ctrl-C locally, SIGTERM from Docker or the host: finish in-flight requests, then exit.
/// A signal handler that fails to install waits forever instead of resolving,
/// so it can never shut the server down by itself.
async fn shutdown() {
    let ctrl_c = async {
        if tokio::signal::ctrl_c().await.is_err() {
            std::future::pending::<()>().await;
        }
    };
    #[cfg(unix)]
    let term = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut s) => {
                s.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };
    #[cfg(not(unix))]
    let term = std::future::pending::<()>();
    tokio::select! {
        () = ctrl_c => {}
        () = term => {}
    }
}
