//! When the app looks for an update by itself.

use std::time::{Duration, SystemTime};

use crate::updates::UpdateError;

/// How often the app looks at the clock. A timer stands still while the Mac sleeps, and the clock does not.
pub const TICK: Duration = Duration::from_mins(15);

const CHECK_PAUSE: Duration = Duration::from_hours(24);

/// The pause after a check that found no network. It doubles with each more of them, up to the usual pause.
const RETRY_PAUSE: Duration = Duration::from_mins(15);

/// It is due at once until the first check.
#[derive(Default)]
pub struct UpdateSchedule {
    last_check: Option<SystemTime>,
    /// The checks in a row that found no network.
    unreachable: u32,
}

impl UpdateSchedule {
    pub fn is_due(&self, now: SystemTime) -> bool {
        self.last_check.is_none_or(|last| {
            // A person can set the clock back. The time that passed is then unknown.
            now.duration_since(last)
                .map_or(true, |passed| passed >= self.pause())
        })
    }

    pub fn note_check(&mut self, now: SystemTime, error: Option<&UpdateError>) {
        self.last_check = Some(now);

        self.unreachable = if error == Some(&UpdateError::Unreachable) {
            self.unreachable.saturating_add(1)
        } else {
            0
        };
    }

    fn pause(&self) -> Duration {
        self.unreachable
            .checked_sub(1)
            .map_or(CHECK_PAUSE, |doublings| {
                RETRY_PAUSE
                    .saturating_mul(2_u32.saturating_pow(doublings))
                    .min(CHECK_PAUSE)
            })
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, SystemTime};

    use super::UpdateSchedule;
    use crate::updates::UpdateError;

    const MINUTE: Duration = Duration::from_mins(1);
    const HOUR: Duration = Duration::from_hours(1);

    #[test]
    fn checks_at_the_start_and_then_once_a_day_by_the_clock() {
        let start = SystemTime::now();
        let mut schedule = UpdateSchedule::default();

        assert!(schedule.is_due(start));

        for error in [None, Some(UpdateError::ServerFailed)] {
            schedule.note_check(start, error.as_ref());

            assert!(!schedule.is_due(start + 23 * HOUR), "{error:?}");
            assert!(schedule.is_due(start + 24 * HOUR), "{error:?}");
        }
    }

    #[test]
    fn tries_again_soon_without_a_network_and_then_less_often() {
        let start = SystemTime::now();
        let mut schedule = UpdateSchedule::default();

        for pause in [15 * MINUTE, 30 * MINUTE, HOUR, 2 * HOUR] {
            schedule.note_check(start, Some(&UpdateError::Unreachable));

            assert!(!schedule.is_due(start + pause - MINUTE), "{pause:?}");
            assert!(schedule.is_due(start + pause), "{pause:?}");
        }

        for _ in 0..40 {
            schedule.note_check(start, Some(&UpdateError::Unreachable));
        }

        assert!(schedule.is_due(start + 24 * HOUR));

        schedule.note_check(start, None);

        assert!(!schedule.is_due(start + 23 * HOUR));
    }

    #[test]
    fn checks_again_when_the_clock_went_back() {
        let start = SystemTime::now();
        let mut schedule = UpdateSchedule::default();

        schedule.note_check(start, None);

        assert!(schedule.is_due(start - HOUR));
    }
}
