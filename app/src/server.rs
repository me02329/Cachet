//! Serveur local : la page Cachet.html embarquée et petite API protégée des autres pages du navigateur.
use crate::{MAX_MESSAGE, dns};
use anyhow::Result;
use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, Request, State as Shared},
    http::{HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use hickory_resolver::TokioResolver;
use serde::Deserialize;
use serde_json::json;
use std::{
    collections::VecDeque,
    sync::{Arc, Mutex, PoisonError},
    time::Duration,
};
use tokio::sync::Notify;

/// La même page que celle proposée en téléchargement.
static PAGE: &[u8] = include_bytes!("../../web/build/index.html");

/// Messages transmis en ligne de commande et pas encore lus par la page.
const MAX_PENDING: usize = 4;

#[derive(Clone)]
pub struct State(Arc<Inner>);
struct Inner {
    port: u16,
    pending: Mutex<VecDeque<(String, Vec<u8>)>>,
    resolver: Option<TokioResolver>,
    stop: Notify,
}

impl State {
    pub fn new(port: u16) -> Self {
        let resolver = TokioResolver::builder_tokio()
            .and_then(|mut b| {
                let o = b.options_mut();
                o.timeout = Duration::from_secs(3);
                o.attempts = 2;
                b.build()
            })
            .ok();
        Self(Arc::new(Inner {
            port,
            pending: Mutex::default(),
            resolver,
            stop: Notify::new(),
        }))
    }

    pub fn store(&self, message: Vec<u8>) -> Result<String> {
        let mut raw = [0u8; 16];
        getrandom::fill(&mut raw).map_err(|e| anyhow::anyhow!("no random source: {e}"))?;
        let token: String = raw.iter().map(|b| format!("{b:02x}")).collect();
        let mut pending = self
            .0
            .pending
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        if pending.len() >= MAX_PENDING {
            pending.pop_front();
        }
        pending.push_back((token.clone(), message));
        Ok(token)
    }

    /// Usage unique : le message quitte la mémoire de l'application dès sa lecture.
    fn take(&self, token: &str) -> Option<Vec<u8>> {
        let mut pending = self
            .0
            .pending
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let at = pending.iter().position(|(t, _)| t == token)?;
        pending.remove(at).map(|(_, m)| m)
    }
}

/// Barrière contre les pages tierces : `Host` exact (rebinding DNS) et, pour l'API, un en-tête
/// qu'une autre origine ne peut pas envoyer sans accord CORS, jamais donné ici.
async fn guard(Shared(state): Shared<State>, request: Request, next: Next) -> Response {
    let port = state.0.port;
    let host = request
        .headers()
        .get(header::HOST)
        .and_then(|h| h.to_str().ok())
        .unwrap_or_default();
    if host != format!("127.0.0.1:{port}") && host != format!("localhost:{port}") {
        return StatusCode::MISDIRECTED_REQUEST.into_response();
    }
    let api = request.uri().path().starts_with("/api/");
    if api && !request.headers().contains_key("x-cachet") {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    for (name, value) in [
        ("x-content-type-options", "nosniff"),
        ("referrer-policy", "no-referrer"),
        ("cross-origin-opener-policy", "same-origin"),
        ("cross-origin-resource-policy", "same-origin"),
        ("x-frame-options", "DENY"),
        // Le reste de la CSP, avec ses empreintes, est écrit dans chaque page par SvelteKit.
        (
            "content-security-policy",
            "frame-ancestors 'none'; object-src 'none'",
        ),
        (
            "permissions-policy",
            "camera=(), microphone=(), geolocation=()",
        ),
    ] {
        headers.insert(name, HeaderValue::from_static(value));
    }
    if api {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

async fn status() -> impl IntoResponse {
    Json(json!({ "app": "cachet", "version": env!("CARGO_PKG_VERSION") }))
}

async fn quit(Shared(state): Shared<State>) -> StatusCode {
    state.0.stop.notify_one();
    StatusCode::NO_CONTENT
}

async fn put_message(Shared(state): Shared<State>, body: Bytes) -> Response {
    match state.store(body.to_vec()) {
        Ok(token) => Json(json!({ "token": token })).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn take_message(Shared(state): Shared<State>, Path(token): Path<String>) -> Response {
    match state.take(&token) {
        Some(m) => ([(header::CONTENT_TYPE, "application/octet-stream")], m).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

#[derive(Deserialize)]
struct DnsQuery {
    name: String,
    r#type: String,
}

async fn dns_lookup(Shared(state): Shared<State>, Query(q): Query<DnsQuery>) -> Response {
    let Some(resolver) = &state.0.resolver else {
        return StatusCode::BAD_GATEWAY.into_response();
    };
    match dns::lookup(resolver, &q.name, &q.r#type).await {
        Ok(records) => Json(json!({ "records": records })).into_response(),
        Err(dns::DnsError::BadQuery) => StatusCode::BAD_REQUEST.into_response(),
        Err(dns::DnsError::Unavailable) => StatusCode::BAD_GATEWAY.into_response(),
    }
}

async fn page() -> impl IntoResponse {
    (
        [
            (header::CONTENT_TYPE, "text/html; charset=utf-8"),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        PAGE,
    )
}

pub fn router(state: State) -> Router {
    Router::new()
        .route("/api/status", get(status))
        .route("/api/quit", post(quit))
        .route(
            "/api/message",
            post(put_message).layer(DefaultBodyLimit::max(MAX_MESSAGE)),
        )
        .route("/api/message/{token}", get(take_message))
        .route("/api/dns", get(dns_lookup))
        .route("/", get(page))
        .layer(middleware::from_fn_with_state(state.clone(), guard))
        .with_state(state)
}

pub async fn serve(listener: tokio::net::TcpListener, state: State) -> Result<()> {
    let app = router(state.clone());
    let server = tokio::spawn(async move { axum::serve(listener, app).await });
    tokio::select! {
        r = server => { r??; }
        () = state.0.stop.notified() => {
            // Le temps que la réponse à « Quitter » parte.
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
        _ = tokio::signal::ctrl_c() => {}
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    const HOST: &str = "127.0.0.1:47821";

    async fn call(
        state: &State,
        method: &str,
        uri: &str,
        host: &str,
        api: bool,
        body: &[u8],
    ) -> (StatusCode, Vec<u8>, axum::http::HeaderMap) {
        let mut req = Request::builder()
            .method(method)
            .uri(uri)
            .header("host", host);
        if api {
            req = req.header("x-cachet", "1");
        }
        let req = req.body(Body::from(body.to_vec())).expect("requête valide");
        let res = router(state.clone()).oneshot(req).await.expect("réponse");
        let (parts, body) = res.into_parts();
        let bytes = body.collect().await.expect("corps").to_bytes().to_vec();
        (parts.status, bytes, parts.headers)
    }

    #[tokio::test]
    async fn rejects_foreign_host_and_missing_header() {
        let s = State::new(47821);
        assert_eq!(
            call(&s, "GET", "/", "pirate.example", false, b"").await.0,
            StatusCode::MISDIRECTED_REQUEST
        );
        assert_eq!(
            call(&s, "GET", "/api/status", HOST, false, b"").await.0,
            StatusCode::FORBIDDEN
        );
        assert_eq!(
            call(&s, "POST", "/api/quit", HOST, false, b"").await.0,
            StatusCode::FORBIDDEN
        );
        assert_eq!(
            call(&s, "GET", "/api/status", HOST, true, b"").await.0,
            StatusCode::OK
        );
    }

    #[tokio::test]
    async fn message_is_read_once() {
        let s = State::new(47821);
        let (code, body, _) = call(
            &s,
            "POST",
            "/api/message",
            HOST,
            true,
            b"From: a@b.example\n",
        )
        .await;
        assert_eq!(code, StatusCode::OK);
        let json: serde_json::Value = serde_json::from_slice(&body).expect("json");
        let uri = format!("/api/message/{}", json["token"].as_str().expect("jeton"));
        assert_eq!(
            call(&s, "GET", &uri, HOST, true, b"").await.1,
            b"From: a@b.example\n"
        );
        assert_eq!(
            call(&s, "GET", &uri, HOST, true, b"").await.0,
            StatusCode::NOT_FOUND
        );
    }

    #[tokio::test]
    async fn pending_messages_are_bounded() {
        let s = State::new(47821);
        let first = s.store(vec![1]).expect("jeton");
        for _ in 0..MAX_PENDING {
            s.store(vec![2]).expect("jeton");
        }
        assert!(s.take(&first).is_none());
    }

    #[tokio::test]
    async fn serves_the_page_with_headers() {
        let s = State::new(47821);
        let (code, body, headers) = call(&s, "GET", "/?ouvrir=0", HOST, false, b"").await;
        assert_eq!(code, StatusCode::OK);
        assert_eq!(body, PAGE);
        assert_eq!(headers["x-frame-options"], "DENY");
        assert_eq!(headers["cache-control"], "no-cache");
        assert_eq!(
            call(&s, "GET", "/../Cargo.toml", HOST, false, b"").await.0,
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            call(&s, "GET", "/api/inconnu", HOST, true, b"").await.0,
            StatusCode::NOT_FOUND
        );
    }

    #[tokio::test]
    async fn dns_refuses_bad_queries() {
        let s = State::new(47821);
        assert_eq!(
            call(&s, "GET", "/api/dns?name=a%20b&type=TXT", HOST, true, b"")
                .await
                .0,
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            call(
                &s,
                "GET",
                "/api/dns?name=exemple.fr&type=AXFR",
                HOST,
                true,
                b""
            )
            .await
            .0,
            StatusCode::BAD_REQUEST
        );
    }
}
