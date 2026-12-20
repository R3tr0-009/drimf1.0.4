use std::fs;
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};

pub struct AuthSidecar {
    child: Option<Child>,
    pub base_url: String,
}

fn find_free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map(|a| a.port())
        .unwrap_or(38471)
}

impl AuthSidecar {
    pub fn start(profile_dir: &PathBuf, server_script: &PathBuf) -> Self {
        let auth_dir = profile_dir.join("auth");
        let _ = fs::create_dir_all(&auth_dir);

        let port = find_free_port();
        let base_url = format!("http://127.0.0.1:{}", port);

        if !server_script.exists() {
            return Self {
                child: None,
                base_url,
            };
        }

        let child = Command::new("node")
            .arg(server_script)
            .env("PORT", port.to_string())
            .env("DRIMF_AUTH_DIR", &auth_dir)
            .current_dir(&auth_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .ok();

        Self { child, base_url }
    }

    pub fn stop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

impl Drop for AuthSidecar {
    fn drop(&mut self) {
        self.stop();
    }
}

pub fn resolve_auth_script(app_dir: &PathBuf) -> PathBuf {
    let candidates = [
        app_dir.join("auth-server").join("server.js"),
        PathBuf::from("drimf-auth-site").join("server.js"),
        PathBuf::from("server.js"),
    ];
    for p in candidates {
        if p.exists() {
            return p;
        }
    }
    app_dir.join("auth-server").join("server.js")
}
