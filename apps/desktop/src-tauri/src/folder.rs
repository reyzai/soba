use std::fs;
use std::io;
use std::path::Path;

/// Deletes a folder and what it holds, also when it is gone already.
pub fn delete(folder: &Path) -> io::Result<()> {
    match fs::remove_dir_all(folder) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}
