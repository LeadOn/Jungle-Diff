//! Talks to the League client: its own API (the LCU, random port, password from the lockfile) and,
//! during a game, the Live Client Data API on port 2999. Both are served on 127.0.0.1 behind a
//! certificate signed by Riot's own root, which is the only root trusted here.

use base64::Engine;
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::client::WebPkiServerVerifier;
use rustls::{CertificateError, ClientConfig, DigitallySignedStruct, RootCertStore, SignatureScheme};
use rustls_pki_types::pem::PemObject;
use rustls_pki_types::{CertificateDer, ServerName, UnixTime};
use std::sync::Arc;
use serde_json::Value;
use std::path::PathBuf;
use std::time::Duration;
use sysinfo::{ProcessRefreshKind, RefreshKind, System, UpdateKind};

/// Riot's root for the client's local certificates, published at
/// https://static.developer.riotgames.com/docs/lol/riotgames.pem
const RIOT_ROOT_PEM: &[u8] = include_bytes!("../certs/riotgames.pem");

const LIVE_CLIENT_URL: &str = "https://127.0.0.1:2999/liveclientdata/allgamedata";

#[derive(Clone, Debug, PartialEq)]
pub struct Credentials {
    pub port: u16,
    pub password: String,
}

/// Accepts the League client's certificate when it chains up to Riot's root, whatever name it carries:
/// it is only ever presented on 127.0.0.1, where a host name proves nothing. Everything else (the chain,
/// its signatures, its dates) is checked by webpki as usual.
#[derive(Debug)]
struct RiotRootVerifier(Arc<WebPkiServerVerifier>);

impl ServerCertVerifier for RiotRootVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        server_name: &ServerName<'_>,
        ocsp_response: &[u8],
        now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        match self.0.verify_server_cert(end_entity, intermediates, server_name, ocsp_response, now) {
            Err(rustls::Error::InvalidCertificate(
                CertificateError::NotValidForName | CertificateError::NotValidForNameContext { .. },
            )) => Ok(ServerCertVerified::assertion()),
            other => other,
        }
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        self.0.verify_tls12_signature(message, cert, dss)
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        self.0.verify_tls13_signature(message, cert, dss)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.0.supported_verify_schemes()
    }
}

/// Builds the one HTTP client used against the League client: Riot's root is the only one trusted.
pub fn http_client() -> reqwest::Client {
    // ring rather than aws-lc (no C toolchain to build it); its missing post-quantum key exchange is
    // what the deprecation is about, and means nothing on the loopback.
    #[allow(deprecated)]
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let mut roots = RootCertStore::empty();
    for cert in CertificateDer::pem_slice_iter(RIOT_ROOT_PEM) {
        roots.add(cert.expect("riotgames.pem is a valid PEM file")).expect("riotgames.pem is a usable root");
    }
    let webpki = WebPkiServerVerifier::builder_with_provider(Arc::new(roots), provider.clone())
        .build()
        .expect("the Riot root verifier builds");
    let tls = ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .expect("TLS versions supported")
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(RiotRootVerifier(webpki)))
        .with_no_client_auth();
    reqwest::Client::builder()
        .tls_backend_preconfigured(tls)
        .timeout(Duration::from_secs(5))
        .no_proxy()
        .build()
        .expect("the League client HTTP client builds")
}

fn lockfile_candidates() -> Vec<PathBuf> {
    let mut paths = riot_installs()
        .map(|installs| league_lockfiles(&installs))
        .unwrap_or_default();
    paths.extend([
        PathBuf::from("C:\\Riot Games\\League of Legends\\lockfile"),
        PathBuf::from("D:\\Riot Games\\League of Legends\\lockfile"),
        PathBuf::from("C:\\Program Files\\Riot Games\\League of Legends\\lockfile"),
        PathBuf::from("/Applications/League of Legends.app/Contents/LoL/lockfile"),
    ]);
    if let Some(home) = std::env::var_os("HOME") {
        paths.push(PathBuf::from(home).join("Applications/League of Legends.app/Contents/LoL/lockfile"));
    }
    paths
}

/// The Riot client's own list of installed games, wherever they were installed.
fn riot_installs() -> Option<Value> {
    let path = match std::env::var_os("PROGRAMDATA") {
        Some(data) => PathBuf::from(data).join("Riot Games").join("RiotClientInstalls.json"),
        None => PathBuf::from("/Users/Shared/Riot Games/RiotClientInstalls.json"),
    };
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

/// `associated_client` maps each game's install to the Riot client: a folder on Windows
/// (`C:/Riot Games/League of Legends/`), the `LeagueClient.app` bundle on macOS, whose folder holds the
/// lockfile. Other games (VALORANT) are left out.
fn league_lockfiles(installs: &Value) -> Vec<PathBuf> {
    installs
        .get("associated_client")
        .and_then(Value::as_object)
        .map(|clients| {
            clients
                .keys()
                .filter(|install| install.contains("League of Legends"))
                .map(|install| {
                    let install = PathBuf::from(install.trim_end_matches(['/', '\\']));
                    let folder = match install.extension() {
                        Some(ext) if ext == "app" => install.parent().map(PathBuf::from).unwrap_or(install),
                        _ => install,
                    };
                    folder.join("lockfile")
                })
                .collect()
        })
        .unwrap_or_default()
}

/// `LeagueClient:<pid>:<port>:<password>:https`
fn parse_lockfile(content: &str) -> Option<Credentials> {
    let parts: Vec<&str> = content.trim().split(':').collect();
    let port = parts.get(2)?.parse().ok()?;
    let password = parts.get(3)?.to_string();
    (!password.is_empty()).then_some(Credentials { port, password })
}

/// The `LeagueClientUx` command line carries the same port and password: the fallback for an install
/// outside the usual folders.
fn credentials_from_process() -> Option<Credentials> {
    let system = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always)),
    )
    .ok()?;
    for process in system.processes().values() {
        let name = process.name().to_string_lossy().to_lowercase();
        if !name.starts_with("leagueclientux") {
            continue;
        }
        let mut port = None;
        let mut password = None;
        for arg in process.cmd() {
            let arg = arg.to_string_lossy();
            if let Some(value) = arg.strip_prefix("--app-port=") {
                port = value.parse().ok();
            } else if let Some(value) = arg.strip_prefix("--remoting-auth-token=") {
                password = Some(value.to_string());
            }
        }
        if let (Some(port), Some(password)) = (port, password) {
            return Some(Credentials { port, password });
        }
    }
    None
}

pub async fn find_credentials() -> Option<Credentials> {
    for path in lockfile_candidates() {
        if let Ok(content) = tokio::fs::read_to_string(&path).await {
            if let Some(credentials) = parse_lockfile(&content) {
                #[cfg(debug_assertions)]
                eprintln!("[desktop] lockfile found at {}, port {}", path.display(), credentials.port);
                return Some(credentials);
            }
        }
    }
    tokio::task::spawn_blocking(credentials_from_process).await.ok().flatten()
}

pub enum Reply {
    Ok(Value),
    /// The client answered with an error status (a 404 while a game is not in the history yet), or
    /// with something unreadable.
    Failed,
    /// Nothing listens any more: the client was closed or restarted on another port.
    Unreachable,
}

pub async fn get(client: &reqwest::Client, credentials: &Credentials, path: &str) -> Reply {
    let auth = base64::engine::general_purpose::STANDARD.encode(format!("riot:{}", credentials.password));
    let url = format!("https://127.0.0.1:{}{}", credentials.port, path);
    match client.get(url).header("Authorization", format!("Basic {auth}")).header("Accept", "application/json").send().await {
        Ok(response) if response.status().is_success() => match response.json::<Value>().await {
            Ok(value) => Reply::Ok(value),
            Err(_) => Reply::Failed,
        },
        Ok(_) => Reply::Failed,
        Err(error) if error.is_connect() => {
            #[cfg(debug_assertions)]
            eprintln!("[desktop] LCU {path} unreachable: {error:?}");
            Reply::Unreachable
        }
        Err(_error) => {
            #[cfg(debug_assertions)]
            eprintln!("[desktop] LCU {path} failed: {_error:?}");
            Reply::Failed
        }
    }
}

/// The game in progress as the game itself serves it (no password, in game only).
pub async fn live_game(client: &reqwest::Client) -> Option<Value> {
    let response = client.get(LIVE_CLIENT_URL).timeout(Duration::from_secs(3)).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    response.json::<Value>().await.ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_league_in_the_riot_installs() {
        let installs = serde_json::json!({ "associated_client": {
            "/Applications/League of Legends.app/Contents/LoL/LeagueClient.app": "/Users/Shared/Riot Games/Riot Client.app",
            "E:/Jeux/Riot Games/League of Legends/": "E:/Jeux/Riot Games/Riot Client/RiotClientServices.exe",
            "C:/Riot Games/VALORANT/live/": "C:/Riot Games/Riot Client/RiotClientServices.exe"
        }});
        // Sorted on both sides: `PathBuf` orders a drive prefix differently on Windows and Unix.
        let mut found = league_lockfiles(&installs);
        found.sort();
        let mut expected = vec![
            PathBuf::from("/Applications/League of Legends.app/Contents/LoL/lockfile"),
            PathBuf::from("E:/Jeux/Riot Games/League of Legends/lockfile"),
        ];
        expected.sort();
        assert_eq!(found, expected);
    }

    #[test]
    fn reads_a_lockfile() {
        let credentials = parse_lockfile("LeagueClient:12345:54321:s3cr3t:https\n").unwrap();
        assert_eq!(credentials, Credentials { port: 54321, password: "s3cr3t".into() });
        assert!(parse_lockfile("garbage").is_none());
    }

    #[test]
    fn builds_the_league_client_http_client() {
        // reqwest only recognises a preconfigured rustls config of its own rustls version, and says so at
        // `build()`: a mismatch after a dependency update would panic at runtime, not fail to compile.
        http_client();
    }
}
