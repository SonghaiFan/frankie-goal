#[cfg(not(debug_assertions))]
use std::net::{TcpListener, TcpStream};
#[cfg(not(debug_assertions))]
use std::path::{Path, PathBuf};
#[cfg(not(debug_assertions))]
use std::process::{Child, Command, Stdio};
#[cfg(not(debug_assertions))]
use std::sync::Mutex;
#[cfg(not(debug_assertions))]
use std::time::{Duration, Instant};

#[cfg(not(debug_assertions))]
use tauri::{Manager, RunEvent};

#[cfg(not(debug_assertions))]
struct ManagedServer(Mutex<Option<Child>>);

#[cfg(not(debug_assertions))]
impl ManagedServer {
    fn shutdown(&self) {
        if let Ok(mut guard) = self.0.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

#[cfg(not(debug_assertions))]
fn extended_path() -> String {
    let base = std::env::var("PATH").unwrap_or_else(|_| "/usr/bin:/bin".into());
    let home = std::env::var("HOME").unwrap_or_default();
    let mut parts: Vec<String> = Vec::new();
    if !home.is_empty() {
        parts.push(format!("{home}/.local/bin"));
        parts.push(format!("{home}/.volta/bin"));
        parts.push(format!("{home}/.asdf/shims"));
        parts.push(format!("{home}/.fnm/current/bin"));
    }
    parts.push("/opt/homebrew/bin".into());
    parts.push("/usr/local/bin".into());
    for entry in base.split(':') {
        if !entry.is_empty() && !parts.iter().any(|p| p == entry) {
            parts.push(entry.into());
        }
    }
    parts.join(":")
}

#[cfg(not(debug_assertions))]
fn resolve_node_binary(path_env: &str) -> PathBuf {
    for dir in path_env.split(':') {
        let candidate = Path::new(dir).join("node");
        if candidate.is_file() {
            return candidate;
        }
    }
    #[cfg(unix)]
    if let Ok(output) = Command::new("/bin/zsh")
        .args(["-lc", "command -v node"])
        .output()
    {
        if output.status.success() {
            let found = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !found.is_empty() {
                let p = PathBuf::from(found);
                if p.is_file() {
                    return p;
                }
            }
        }
    }
    PathBuf::from("node")
}

#[cfg(not(debug_assertions))]
fn resolve_server_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("Failed to resolve resource dir: {e}"))?;
    let candidates = [
        resource_dir.join("resources").join("server"),
        resource_dir.join("server"),
    ];
    for dir in candidates {
        if dir.join("server.js").is_file() {
            return Ok(dir);
        }
    }
    Err(format!(
        "Bundled Next.js server.js not found under {}",
        resource_dir.display()
    ))
}

#[cfg(not(debug_assertions))]
fn pick_free_port() -> Result<u16, String> {
    let listener =
        TcpListener::bind("127.0.0.1:0").map_err(|e| format!("Failed to bind local port: {e}"))?;
    listener
        .local_addr()
        .map(|addr| addr.port())
        .map_err(|e| format!("Failed to read local port: {e}"))
}

#[cfg(not(debug_assertions))]
fn wait_for_server(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if TcpStream::connect(("127.0.0.1", port)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(80));
    }
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(not(debug_assertions))]
    let builder = builder.setup(|app| {
        let handle = app.handle().clone();
        let server_dir = resolve_server_dir(&handle)?;
        let app_data_dir = handle
            .path()
            .app_data_dir()
            .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
        std::fs::create_dir_all(&app_data_dir)?;

        let data_file = app_data_dir.join("workspace.json");
        let mcp_server = server_dir.join("mcp").join("server.mts");
        let port = pick_free_port()?;
        let path_env = extended_path();
        let node_bin = resolve_node_binary(&path_env);

        let child = Command::new(&node_bin)
            .arg("server.js")
            .current_dir(&server_dir)
            .env("PORT", port.to_string())
            .env("HOSTNAME", "127.0.0.1")
            .env("NODE_ENV", "production")
            .env("PATH", &path_env)
            .env("FRANKIE_GOAL_DATA_FILE", &data_file)
            .env("FRANKIE_GOAL_MCP_SERVER", &mcp_server)
            .stdout(Stdio::null())
            .stderr(Stdio::inherit())
            .spawn()
            .map_err(|e| {
                format!(
                    "Failed to launch Node server ({}): {e}",
                    node_bin.display()
                )
            })?;

        app.manage(ManagedServer(Mutex::new(Some(child))));

        let nav_handle = handle.clone();
        std::thread::spawn(move || {
            if wait_for_server(port, Duration::from_secs(15)) {
                if let Some(window) = nav_handle.get_webview_window("main") {
                    if let Ok(url) = tauri::Url::parse(&format!("http://127.0.0.1:{port}")) {
                        let _ = window.navigate(url);
                    }
                }
            }
        });

        Ok(())
    });

    let app = builder
        .build(tauri::generate_context!())
        .expect("error while building Frankie Goal desktop app");

    app.run(|_app_handle, _event| {
        #[cfg(not(debug_assertions))]
        if let RunEvent::Exit = _event {
            if let Some(server) = _app_handle.try_state::<ManagedServer>() {
                server.shutdown();
            }
        }
    });
}
