//! Cachet : sert l'interface embarquée sur une adresse locale fixe et ouvre le navigateur.
//!
//! Rien n'est écrit sur le disque. L'adresse ne change pas : elle peut être mise en favori.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dns;
mod instance;
mod server;

use anyhow::{Context, Result, bail};
use std::{net::Ipv4Addr, path::PathBuf};

/// Sous la plage des ports éphémères de Windows, pour ne pas être pris au hasard.
const DEFAULT_PORT: u16 = 47821;
/// Ports essayés si un autre programme occupe le premier.
const FALLBACKS: u16 = 5;
pub const MAX_MESSAGE: usize = 25 * 1024 * 1024;

struct Args {
    port: Option<u16>,
    open: bool,
    file: Option<PathBuf>,
}

fn parse_args(args: impl Iterator<Item = std::ffi::OsString>) -> Result<Args> {
    let mut out = Args {
        port: None,
        open: true,
        file: None,
    };
    let mut args = args;
    while let Some(arg) = args.next() {
        match arg.to_str() {
            Some("--no-open") => out.open = false,
            Some("--port") => {
                let value = args.next().context("--port expects a number")?;
                out.port = Some(
                    value
                        .to_string_lossy()
                        .parse()
                        .context("invalid port number")?,
                );
            }
            Some(flag) if flag.starts_with("--") => bail!("unknown option: {flag}"),
            _ => out.file = Some(arg.into()),
        }
    }
    Ok(out)
}

fn read_message(path: &PathBuf) -> Result<Vec<u8>> {
    let size = std::fs::metadata(path)
        .with_context(|| format!("Unreadable file: {}", path.display()))?
        .len();
    if size > MAX_MESSAGE as u64 {
        bail!("File too large (25 MB at most): {}", path.display());
    }
    std::fs::read(path).with_context(|| format!("Unreadable file: {}", path.display()))
}

fn url(port: u16, token: Option<&str>) -> String {
    match token {
        Some(t) => format!("http://127.0.0.1:{port}/?ouvrir={t}"),
        None => format!("http://127.0.0.1:{port}/"),
    }
}

/// Ouvre la page, ou écrit seulement son adresse avec `--no-open`.
fn present(open: bool, target: &str) -> Result<()> {
    if !open {
        use std::io::Write;
        // Sans sortie standard (double-clic), il n'y a personne à prévenir.
        let _ = writeln!(std::io::stdout(), "{target}");
        return Ok(());
    }
    webbrowser::open(target).with_context(|| format!("No browser found. Open {target}"))
}

async fn run() -> Result<()> {
    let args = parse_args(std::env::args_os().skip(1))?;
    let message = args.file.as_ref().map(read_message).transpose()?;
    let first = args.port.unwrap_or(DEFAULT_PORT);
    let last = if args.port.is_some() {
        first
    } else {
        first + FALLBACKS - 1
    };

    for port in first..=last {
        match tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await {
            Ok(listener) => {
                let state = server::State::new(port);
                let token = message.map(|m| state.store(m)).transpose()?;
                // L'écoute est déjà ouverte : le navigateur attend au pire la première réponse.
                present(args.open, &url(port, token.as_deref()))?;
                return server::serve(listener, state).await;
            }
            // Déjà lancé : on lui passe le fichier et on rouvre simplement la page.
            Err(_) if instance::is_cachet(port).await => {
                let token = match &message {
                    Some(m) => Some(instance::hand_over(port, m).await?),
                    None => None,
                };
                return present(args.open, &url(port, token.as_deref()));
            }
            Err(_) => {}
        }
    }
    bail!("Ports {first} to {last} are used by other programs.")
}

/// Sans console, une erreur serait invisible.
fn report(error: &anyhow::Error) {
    let text = format!("{error:#}");
    eprintln!("{text}");
    #[cfg(all(windows, not(debug_assertions)))]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
        let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
        let (text, title) = (wide(&text), wide("Cachet"));
        // SAFETY: chaînes UTF-16 terminées par zéro, vivantes pendant l'appel.
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                title.as_ptr(),
                MB_OK | MB_ICONERROR,
            )
        };
    }
}

#[tokio::main]
async fn main() -> std::process::ExitCode {
    match run().await {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(e) => {
            report(&e);
            std::process::ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Result<Args> {
        parse_args(list.iter().map(std::ffi::OsString::from))
    }

    #[test]
    fn reads_options_and_file() {
        let a = args(&["--no-open", "--port", "5000", "mail.eml"]).expect("arguments valides");
        assert!(!a.open);
        assert_eq!(a.port, Some(5000));
        assert_eq!(a.file, Some(PathBuf::from("mail.eml")));
    }

    #[test]
    fn rejects_bad_options() {
        assert!(args(&["--port"]).is_err());
        assert!(args(&["--port", "abc"]).is_err());
        assert!(args(&["--inconnu"]).is_err());
    }

    #[test]
    fn missing_file_is_an_error() {
        assert!(read_message(&PathBuf::from("absent.eml")).is_err());
    }
}
