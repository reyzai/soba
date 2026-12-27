use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};

use tauri::{Manager, Runtime, WebviewWindow};

/// The steps of Safari's page zoom.
const LEVELS: [f64; 9] = [0.5, 0.75, 0.85, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0];
const ACTUAL_LEVEL: usize = 3;

/// The zoom of each board window, by the label of the window.
#[derive(Default)]
pub struct PageZoom(Mutex<HashMap<String, usize>>);

pub enum ZoomStep {
    ActualSize,
    In,
    Out,
}

impl PageZoom {
    /// The factor of the page's size. 1 is the actual size.
    pub fn factor(&self, label: &str) -> f64 {
        let levels = self.0.lock().unwrap_or_else(PoisonError::into_inner);

        LEVELS[levels.get(label).copied().unwrap_or(ACTUAL_LEVEL)]
    }

    fn change(&self, label: &str, step: &ZoomStep) {
        let mut levels = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let level = levels.entry(label.to_owned()).or_insert(ACTUAL_LEVEL);

        *level = match step {
            ZoomStep::ActualSize => ACTUAL_LEVEL,
            ZoomStep::In => (*level + 1).min(LEVELS.len() - 1),
            ZoomStep::Out => level.saturating_sub(1),
        };

        drop(levels);
    }
}

pub fn zoom<R: Runtime>(window: &WebviewWindow<R>, step: &ZoomStep) -> tauri::Result<()> {
    let zoom = window.state::<PageZoom>();

    zoom.change(window.label(), step);

    window.set_zoom(zoom.factor(window.label()))
}
