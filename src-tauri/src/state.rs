use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Default, Clone)]
pub struct Account {
    pub username: String,
    pub email: String,
    pub logged_in: bool,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct PasswordEntry {
    pub site: String,
    pub login: String,
    pub secret: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct HistoryEntry {
    pub title: String,
    pub url: String,
    pub visited_at: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct BookmarkEntry {
    pub title: String,
    pub url: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct BrowserState {
    pub theme: String,
    pub engine: String,
    pub icon_preset: String,
    pub auto_open_search_tabs: bool,
    pub ai_endpoint: String,
    pub tabs: Vec<serde_json::Value>,
    pub active_tab: usize,
    pub account: Account,
    pub passwords: Vec<PasswordEntry>,
    pub history: Vec<HistoryEntry>,
    pub bookmarks: Vec<BookmarkEntry>,
}

impl Default for BrowserState {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            engine: "duckduckgo".to_string(),
            icon_preset: "drimf_pulse".to_string(),
            auto_open_search_tabs: false,
            ai_endpoint: "http://127.0.0.1:11434/api/generate".to_string(),
            tabs: vec![serde_json::json!({ "title": "Новая вкладка", "url": "about:blank" })],
            active_tab: 0,
            account: Account::default(),
            passwords: Vec::new(),
            history: Vec::new(),
            bookmarks: Vec::new(),
        }
    }
}

pub fn state_path() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("DrimfBrowser");
    let _ = fs::create_dir_all(&dir);
    dir.join("state.json")
}

pub fn load_state() -> BrowserState {
    let p = state_path();
    fs::read_to_string(p)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_state_to_disk(state: &BrowserState) -> Result<(), String> {
    let json = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(state_path(), json).map_err(|e| e.to_string())
}
