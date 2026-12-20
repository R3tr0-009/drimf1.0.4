#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod auth_sidecar;
mod gpu;
mod state;

use auth_sidecar::{resolve_auth_script, AuthSidecar};
use state::{load_state, save_state_to_disk, Account, BrowserState};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};

struct AppState(Mutex<BrowserState>);
struct AuthState(Mutex<AuthSidecar>);

#[tauri::command]
fn get_state(app: State<AppState>) -> BrowserState {
    app.0.lock().unwrap().clone()
}

#[tauri::command]
fn save_all(app: State<AppState>, next: BrowserState) -> Result<(), String> {
    let mut guard = app.0.lock().unwrap();
    *guard = next;
    save_state_to_disk(&guard)
}

#[tauri::command]
fn sign_in_local(app: State<AppState>, username: String, email: String) -> Result<Account, String> {
    let mut guard = app.0.lock().unwrap();
    guard.account = Account {
        username: username.trim().to_string(),
        email: email.trim().to_string(),
        logged_in: !username.trim().is_empty(),
    };
    save_state_to_disk(&guard)?;
    Ok(guard.account.clone())
}

#[tauri::command]
fn get_auth_url(auth: State<AuthState>) -> String {
    auth.0.lock().unwrap().base_url.clone()
}

#[tauri::command]
fn get_system_stats() -> gpu::SystemStats {
    gpu::read_system_stats()
}

#[tauri::command]
fn win_minimize(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn win_toggle_maximize(window: tauri::Window) {
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }
}

#[tauri::command]
fn win_close(window: tauri::Window) {
    let _ = window.close();
}

fn main() {
    let initial = load_state();
    let appdata = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    let profile_dir = appdata.join("DrimfBrowser");
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."));
    let sidecar = AuthSidecar::start(&profile_dir, &resolve_auth_script(&exe_dir));

    tauri::Builder::default()
        .manage(AppState(Mutex::new(initial)))
        .manage(AuthState(Mutex::new(sidecar)))
        .invoke_handler(tauri::generate_handler![
            get_state,
            save_all,
            sign_in_local,
            get_auth_url,
            get_system_stats,
            win_minimize,
            win_toggle_maximize,
            win_close
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                if let Ok(guard) = window.state::<AppState>().0.lock() {
                    let _ = save_state_to_disk(&guard);
                }
                if let Ok(mut guard) = window.state::<AuthState>().0.lock() {
                    guard.stop();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("failed to run Drimf Browser");
}
