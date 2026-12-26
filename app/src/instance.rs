//! Dialogue avec une instance déjà lancée. Deux requêtes locales : pas de client HTTP embarqué.
use anyhow::{Context, Result};
use std::{net::Ipv4Addr, time::Duration};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

async fn request(port: u16, method: &str, path: &str, body: &[u8]) -> Result<String> {
    let exchange = async {
        let mut s = tokio::net::TcpStream::connect((Ipv4Addr::LOCALHOST, port)).await?;
        let head = format!(
            "{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nX-Cachet: 1\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        );
        s.write_all(head.as_bytes()).await?;
        s.write_all(body).await?;
        let mut out = Vec::new();
        s.take(64 * 1024).read_to_end(&mut out).await?;
        anyhow::Ok(String::from_utf8_lossy(&out).into_owned())
    };
    let response = tokio::time::timeout(Duration::from_secs(5), exchange).await??;
    let (head, body) = response
        .split_once("\r\n\r\n")
        .context("unreadable answer")?;
    anyhow::ensure!(head.starts_with("HTTP/1.1 200"), "unexpected answer");
    Ok(body.to_owned())
}

pub async fn is_cachet(port: u16) -> bool {
    request(port, "GET", "/api/status", &[])
        .await
        .is_ok_and(|b| b.contains("\"app\":\"cachet\""))
}

pub async fn hand_over(port: u16, message: &[u8]) -> Result<String> {
    let body = request(port, "POST", "/api/message", message)
        .await
        .context("The running instance refused the file")?;
    let json: serde_json::Value = serde_json::from_str(&body)?;
    Ok(json["token"].as_str().context("missing token")?.to_owned())
}
