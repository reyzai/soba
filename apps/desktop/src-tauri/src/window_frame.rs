//! The place and the size of a window, in the physical pixels that all displays share.

use tauri::{PhysicalPosition, PhysicalRect, PhysicalSize};

pub type Frame = PhysicalRect<i32, u32>;

/// The start and the length of a frame along one axis.
type Side = (i32, u32);

/// Moves a frame into the display that shows most of it, and makes it smaller when the display is.
/// Without the display of the last time, that is the first one.
pub fn fit(frame: Frame, displays: &[Frame]) -> Frame {
    // The last of equal ones wins, so the first display stands at the end.
    let Some(display) = displays
        .iter()
        .rev()
        .max_by_key(|display| measure_shared_area(frame, **display))
    else {
        return frame;
    };

    let (x, width) = fit_side(
        (frame.position.x, frame.size.width),
        (display.position.x, display.size.width),
    );

    let (y, height) = fit_side(
        (frame.position.y, frame.size.height),
        (display.position.y, display.size.height),
    );

    Frame {
        position: PhysicalPosition::new(x, y),
        size: PhysicalSize::new(width, height),
    }
}

/// The place of a window in the middle of a display.
pub fn center(size: PhysicalSize<u32>, display: Frame) -> PhysicalPosition<i32> {
    let center_side = |length: u32, (start, display_length): Side| {
        start.saturating_add_unsigned(display_length.saturating_sub(length) / 2)
    };

    PhysicalPosition::new(
        center_side(size.width, (display.position.x, display.size.width)),
        center_side(size.height, (display.position.y, display.size.height)),
    )
}

/// The first place that no other window has, one step further each time.
pub fn find_free_place(
    place: PhysicalPosition<i32>,
    step: PhysicalPosition<i32>,
    taken: &[PhysicalPosition<i32>],
) -> PhysicalPosition<i32> {
    let mut free = place;

    while taken.contains(&free) {
        free.x += step.x;
        free.y += step.y;
    }

    free
}

fn measure_shared_area(frame: Frame, display: Frame) -> u64 {
    let width = measure_shared_length(
        (frame.position.x, frame.size.width),
        (display.position.x, display.size.width),
    );

    let height = measure_shared_length(
        (frame.position.y, frame.size.height),
        (display.position.y, display.size.height),
    );

    u64::from(width) * u64::from(height)
}

fn measure_shared_length(one: Side, other: Side) -> u32 {
    let start = one.0.max(other.0);
    let end = find_end(one).min(find_end(other));

    u32::try_from(end.saturating_sub(start)).unwrap_or(0)
}

fn fit_side((start, length): Side, display: Side) -> Side {
    let length = length.min(display.1);
    let last_start = find_end(display).saturating_sub_unsigned(length);

    (start.clamp(display.0, last_start), length)
}

const fn find_end((start, length): Side) -> i32 {
    start.saturating_add_unsigned(length)
}

#[cfg(test)]
mod tests {
    use tauri::{PhysicalPosition, PhysicalSize};

    use super::{Frame, center, find_free_place, fit};

    type Numbers = (i32, i32, u32, u32);

    /// A laptop with its menu bar, and a larger display on its left.
    const LAPTOP: Numbers = (0, 74, 3024, 1890);
    const LARGE_DISPLAY: Numbers = (-5120, 0, 5120, 2880);

    fn frame((x, y, width, height): Numbers) -> Frame {
        Frame {
            position: PhysicalPosition::new(x, y),
            size: PhysicalSize::new(width, height),
        }
    }

    fn fit_numbers(saved: Numbers, displays: &[Numbers]) -> Numbers {
        let displays: Vec<_> = displays.iter().copied().map(frame).collect();
        let Frame { position, size } = fit(frame(saved), &displays);

        (position.x, position.y, size.width, size.height)
    }

    #[test]
    fn keeps_a_frame_that_a_display_shows_whole() {
        for saved in [(100, 200, 2720, 1720), LAPTOP, (-5000, 100, 4000, 2600)] {
            assert_eq!(fit_numbers(saved, &[LAPTOP, LARGE_DISPLAY]), saved);
        }
    }

    #[test]
    fn brings_a_frame_back_when_its_display_is_gone() {
        assert_eq!(fit_numbers((-5000, 100, 4000, 2600), &[LAPTOP]), LAPTOP);
        assert_eq!(
            fit_numbers((-3000, 1500, 1000, 800), &[LAPTOP]),
            (0, 1164, 1000, 800)
        );
    }

    #[test]
    fn moves_a_frame_that_hangs_over_an_edge_into_its_display() {
        assert_eq!(
            fit_numbers((2900, 1900, 1000, 800), &[LAPTOP, LARGE_DISPLAY]),
            (2024, 1164, 1000, 800)
        );
        assert_eq!(
            fit_numbers((-900, 200, 1000, 800), &[LAPTOP, LARGE_DISPLAY]),
            (-1000, 200, 1000, 800)
        );
    }

    #[test]
    fn keeps_a_frame_when_macos_names_no_display() {
        assert_eq!(
            fit_numbers((100, 200, 2720, 1720), &[]),
            (100, 200, 2720, 1720)
        );
    }

    #[test]
    fn centers_a_window_in_its_display() {
        for (display, place) in [(LAPTOP, (1032, 599)), (LARGE_DISPLAY, (-3040, 1020))] {
            let position = center(PhysicalSize::new(960, 840), frame(display));

            assert_eq!((position.x, position.y), place);
        }
    }

    #[test]
    fn puts_a_new_window_beside_the_ones_that_it_would_cover() {
        let step = PhysicalPosition::new(56, 56);
        let [first, second, third] =
            [(100, 100), (156, 156), (212, 212)].map(PhysicalPosition::from);

        assert_eq!(find_free_place(first, step, &[]), first);
        assert_eq!(find_free_place(first, step, &[third]), first);
        assert_eq!(find_free_place(first, step, &[second, first]), third);
    }
}
