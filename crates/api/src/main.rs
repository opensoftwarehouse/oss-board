use std::sync::Arc;

use api::{AppState, config::Config, router};
use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // local runs read crates/api/.env from any working directory; release
    // builds (deploys) see only the real environment. Set variables win.
    #[cfg(debug_assertions)]
    let _ = dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/.env"));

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
    // lazy: the server starts even while Postgres is still booting; /health tells the truth
    let db = PgPoolOptions::new()
        .max_connections(10)
        .connect_lazy(&config.database_url)?;
    let state = AppState {
        db,
        keys: Arc::new(config.keys),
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
