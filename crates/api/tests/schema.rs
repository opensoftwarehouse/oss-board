// Constraints the API relies on, checked against the real migrations.
use sqlx::PgPool;

async fn project(db: &PgPool) -> String {
    let ws: (String,) = sqlx::query_as(
        "INSERT INTO workspaces (slug, name) VALUES ('oss-house', 'OSS House') RETURNING id::text",
    )
    .fetch_one(db)
    .await
    .unwrap();
    let p: (String,) = sqlx::query_as(
        "INSERT INTO projects (workspace_id, key, name) VALUES ($1::uuid, 'OSS', 'OSS') RETURNING id::text",
    )
    .bind(&ws.0)
    .fetch_one(db)
    .await
    .unwrap();
    p.0
}

async fn task(db: &PgPool, project: &str, number: i32, rank: &str) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO tasks (project_id, number, title, status, rank) VALUES ($1::uuid, $2, 't', 'todo', $3)",
    )
    .bind(project)
    .bind(number)
    .bind(rank)
    .execute(db)
    .await
    .map(|_| ())
}

#[sqlx::test]
async fn ranks_sort_byte_by_byte(db: PgPool) {
    let p = project(&db).await;
    for (n, rank) in [(1, "a0"), (2, "Zz"), (3, "a0V")] {
        task(&db, &p, n, rank).await.unwrap();
    }
    let ranks: Vec<(String,)> = sqlx::query_as("SELECT rank FROM tasks ORDER BY rank")
        .fetch_all(&db)
        .await
        .unwrap();
    let ranks: Vec<_> = ranks.into_iter().map(|r| r.0).collect();
    // a linguistic collation would put "a0" before "Zz"
    assert_eq!(ranks, ["Zz", "a0", "a0V"]);
}

#[sqlx::test]
async fn a_task_number_is_unique_in_its_project(db: PgPool) {
    let p = project(&db).await;
    task(&db, &p, 1, "a0").await.unwrap();
    assert!(task(&db, &p, 1, "a1").await.is_err());
}

#[sqlx::test]
async fn handles_are_unique_ignoring_case(db: PgPool) {
    sqlx::query("INSERT INTO users (id, name, handle) VALUES ('u1', 'Luan', 'luan')")
        .execute(&db)
        .await
        .unwrap();
    let dup = sqlx::query("INSERT INTO users (id, name, handle) VALUES ('u2', 'Luan', 'Luan')")
        .execute(&db)
        .await;
    assert!(dup.is_err());
}

#[sqlx::test]
async fn only_github_invites_name_a_handle(db: PgPool) {
    sqlx::query("INSERT INTO users (id, name, handle) VALUES ('u1', 'D', 'di0rio')")
        .execute(&db)
        .await
        .unwrap();
    let ws: (String,) =
        sqlx::query_as("INSERT INTO workspaces (slug, name) VALUES ('w', 'W') RETURNING id::text")
            .fetch_one(&db)
            .await
            .unwrap();
    let insert = |kind: &'static str, handle: Option<&'static str>, hash: &'static [u8]| {
        sqlx::query(
            "INSERT INTO invites (workspace_id, kind, github_handle, role, token_hash, token_secret, created_by)
             VALUES ($1::uuid, $2, $3, 'member', $4, '\\x00', 'u1')",
        )
        .bind(ws.0.clone())
        .bind(kind)
        .bind(handle)
        .bind(hash)
        .execute(&db)
    };
    assert!(insert("link", None, b"a").await.is_ok());
    assert!(insert("github", Some("luan"), b"b").await.is_ok());
    assert!(insert("link", Some("luan"), b"c").await.is_err());
    assert!(insert("github", None, b"d").await.is_err());
}
