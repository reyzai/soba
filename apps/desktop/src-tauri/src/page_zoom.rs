use std::sync::{Mutex, PoisonError};

use tauri::{Manager, Runtime, WebviewWindow};

/// The steps of Safari's page zoom.
const LEVELS: [f64; 9] = [0.5, 0.75, 0.85, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0];
const ACTUAL_LEVEL: usize = 3;

pub struct PageZoom(Mutex<usize>);

pub enum ZoomStep {
    ActualSize,
    In,
    Out,
}

impl Default for PageZoom {
    fn default() -> Self {
        Self(Mutex::new(ACTUAL_LEVEL))
    }
}

impl PageZoom {
    /// The factor of the page's size. 1 is the actual size.
    pub fn factor(&self) -> f64 {
        LEVELS[*self.0.lock().unwrap_or_else(PoisonError::into_inner)]
    }

    fn change(&self, step: &ZoomStep) {
        let mut level = self.0.lock().unwrap_or_else(PoisonError::into_inner);

        *level = match step {
            ZoomStep::ActualSize => ACTUAL_LEVEL,
            ZoomStep::In => (*level + 1).min(LEVELS.len() - 1),
            ZoomStep::Out => level.saturating_sub(1),
        };
    }
}

pub fn zoom<R: Runtime>(window: &WebviewWindow<R>, step: &ZoomStep) -> tauri::Result<()> {
    let zoom = window.state::<PageZoom>();

    zoom.change(step);

    window.set_zoom(zoom.factor())
}
