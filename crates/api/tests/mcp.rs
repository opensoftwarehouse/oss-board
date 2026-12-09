// The MCP server (ADR 0007) over real HTTP: a token is required, the tools
// work through the REST routes, and an agent's writes reach the board as
// that agent (ADR 0022).
mod common;

use std::net::SocketAddr;

use api::router;
use common::{call, jwks_server, state_with, token_for};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio_tungstenite::{connect_async, tungstenite::Message};

struct Mcp {
    http: reqwest::Client,
    url: String,
    token: String,
    session: Option<String>,
}

impl Mcp {
    async fn post(&self, body: Value) -> reqwest::Response {
        let mut req = self
            .http
            .post(&self.url)
            .header("accept", "application/json, text/event-stream")
            .header("content-type", "application/json")
            .header("mcp-protocol-version", "2025-06-18")
            .bearer_auth(&self.token)
            .body(body.to_string());
        if let Some(id) = &self.session {
            req = req.header("mcp-session-id", id);
        }
        req.send().await.unwrap()
    }

    /// One JSON-RPC answer, from a JSON body or the first SSE `data:` line.
    async fn rpc(&self, id: u64, method: &str, params: Value) -> Value {
        let res = self
            .post(json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params }))
            .await;
        let text = res.text().await.unwrap();
        let body = text
            .lines()
            .filter_map(|l| l.strip_prefix("data:"))
            .map(str::trim)
            .find(|l| !l.is_empty())
            .unwrap_or(&text);
        serde_json::from_str(body).unwrap_or_else(|_| panic!("not JSON-RPC: {text}"))
    }

    async fn connect(addr: SocketAddr, token: &str) -> Self {
        let mut mcp = Mcp {
            http: reqwest::Client::new(),
            url: format!("http://{addr}/mcp"),
            token: token.to_owned(),
            session: None,
        };
        let init = json!({
            "jsonrpc": "2.0", "id": 0, "method": "initialize",
            "params": {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": { "name": "claude-code", "version": "1" }
            }
        });
        let res = mcp.post(init).await;
        assert!(res.status().is_success(), "{}", res.status());
        mcp.session = res
            .headers()
            .get("mcp-session-id")
            .map(|v| v.to_str().unwrap().to_owned());
        res.text().await.unwrap();
        mcp.post(json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }))
            .await;
        mcp
    }

    async fn tool(&self, id: u64, name: &str, arguments: Value) -> (bool, String) {
        let answer = self
            .rpc(
                id,
                "tools/call",
                json!({ "name": name, "arguments": arguments }),
            )
            .await;
        let result = &answer["result"];
        let text = result["content"][0]["text"]
            .as_str()
            .unwrap_or("")
            .to_owned();
        (result["isError"] == true, text)
    }
}

#[sqlx::test]
async fn an_agent_works_the_board_through_mcp(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let served = router(app.clone());
    tokio::spawn(async move { axum::serve(listener, served).await.unwrap() });

    let owner = token_for("u_di0rio", "di0rio");
    let (_, ws) = call(
        &app,
        "POST",
        "/workspaces",
        Some(&owner),
        Some(json!({ "name": "OSS", "slug": "oss" })),
    )
    .await;
    let ws_id = ws["id"].as_str().unwrap();
    let (_, project) = call(
        &app,
        "POST",
        &format!("/workspaces/{ws_id}/projects"),
        Some(&owner),
        Some(json!({ "name": "Board", "key": "oss" })),
    )
    .await;
    let (_, created) = call(
        &app,
        "POST",
        "/me/tokens",
        Some(&owner),
        Some(json!({ "name": "claude", "scope": "write", "expiresAt": null })),
    )
    .await;
    let pat = created["secret"].as_str().unwrap().to_owned();

    // no token, no MCP
    let anonymous = reqwest::Client::new()
        .post(format!("http://{addr}/mcp"))
        .body("{}")
        .send()
        .await
        .unwrap();
    assert_eq!(anonymous.status(), 401);

    // a person's board, listening
    let (mut socket, _) = connect_async(format!("ws://{addr}/ws")).await.unwrap();
    socket
        .send(Message::Text(
            json!({ "type": "auth", "token": owner }).to_string().into(),
        ))
        .await
        .unwrap();
    let topic = format!("project:{}", project["id"].as_str().unwrap());
    socket
        .send(Message::Text(
            json!({ "type": "subscribe", "topic": topic })
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let mut events = async move || loop {
        let Some(Ok(Message::Text(text))) = socket.next().await else {
            panic!("socket closed")
        };
        let message: Value = serde_json::from_str(text.as_str()).unwrap();
        if message["type"] == "event" {
            return message["event"].clone();
        }
    };

    let mcp = Mcp::connect(addr, &pat).await;
    let tools = mcp.rpc(1, "tools/list", json!({})).await;
    let names: Vec<&str> = tools["result"]["tools"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["name"].as_str().unwrap())
        .collect();
    for tool in [
        "list_projects",
        "list_tasks",
        "get_task",
        "create_task",
        "update_task",
        "move_task",
        "assign_task",
    ] {
        assert!(names.contains(&tool), "missing {tool}: {names:?}");
    }

    let (failed, text) = mcp
        .tool(
            2,
            "create_task",
            json!({ "project": "OSS", "title": "Wire MCP", "description": "via **MCP**" }),
        )
        .await;
    assert!(!failed, "{text}");
    assert!(text.contains("OSS-1"), "{text}");
    let event = events().await;
    assert_eq!(event["type"], "task.created");
    assert_eq!(
        event["agent"],
        json!({ "name": "claude-code", "color": "orange", "owner": "di0rio" })
    );

    let (failed, text) = mcp
        .tool(
            3,
            "move_task",
            json!({ "task": "oss-1", "status": "in_progress" }),
        )
        .await;
    assert!(!failed, "{text}");
    assert_eq!(events().await["changes"]["status"], "in_progress");

    let (failed, text) = mcp
        .tool(
            4,
            "assign_task",
            json!({ "task": "OSS-1", "assignee": "@di0rio" }),
        )
        .await;
    assert!(!failed, "{text}");
    assert_eq!(events().await["changes"]["assigneeId"], "u_di0rio");

    let (_, text) = mcp.tool(5, "get_task", json!({ "task": "OSS-1" })).await;
    assert!(
        text.contains("via **MCP**") && text.contains("in_progress"),
        "{text}"
    );

    // the API's own refusal comes back as a tool error the model can read
    let (failed, text) = mcp
        .tool(6, "move_task", json!({ "task": "OSS-9", "status": "done" }))
        .await;
    assert!(failed);
    assert!(text.contains("No task OSS-9"), "{text}");
}
