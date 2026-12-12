//! Stores secrets such as the Notion key in the operating system's password store
//! (Windows Credential Manager on Windows), never in Bloom's own files or backups.

const SERVICE: &str = "app.bloom.learning";
/// Only these names can be used, so the web side can't read arbitrary credentials.
const ALLOWED: [&str; 1] = ["notion"];

fn entry(name: &str) -> Result<keyring::Entry, String> {
  if !ALLOWED.contains(&name) {
    return Err(format!("unknown secret: {name}"));
  }
  keyring::Entry::new(SERVICE, name).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_get(name: String) -> Result<Option<String>, String> {
  match entry(&name)?.get_password() {
    Ok(value) => Ok(Some(value)),
    Err(keyring::Error::NoEntry) => Ok(None),
    Err(e) => Err(e.to_string()),
  }
}

#[tauri::command]
pub fn secret_set(name: String, value: String) -> Result<(), String> {
  entry(&name)?.set_password(value.trim()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_delete(name: String) -> Result<(), String> {
  match entry(&name)?.delete_credential() {
    Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
    Err(e) => Err(e.to_string()),
  }
}
