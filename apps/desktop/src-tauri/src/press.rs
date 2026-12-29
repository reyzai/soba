//! The press of the person on a window, for each thing that its page must not cause alone: a change of an agent, the menu
//! of the servers, and a link that opens in the default browser. It comes from the events that macOS gave to the app.
//! `WebKit` cannot say it: it takes each script that the app runs in a page for a press, and the code of the page runs
//! inside of it.

use std::mem;
use std::sync::{Mutex, MutexGuard, PoisonError};

use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{
    NSApplication, NSEvent, NSEventModifierFlags, NSEventType, NSPopUpMenuWindowLevel, NSWindow,
    NSWorkspace,
};
use objc2_foundation::NSProcessInfo;
use tauri::{AppHandle, EventLoopMessage, Manager, Runtime};
use tauri_runtime_wry::tao::event::{DeviceEvent, ElementState, Event};
use tauri_runtime_wry::tao::event_loop::{ControlFlow, EventLoopProxy, EventLoopWindowTarget};
use tauri_runtime_wry::{
    Context, EventLoopIterationContext, Message, Plugin, PluginBuilder, WebContextStore,
};
use tokio::sync::oneshot;

use crate::native_window;

/// The page asks right after the press. In seconds, as macOS counts the time of its events.
const PRESS_LIMIT: f64 = 2.0;

/// Return, Enter and Space, the keys that press a button.
const KEYS: [u16; 3] = [36, 76, 49];

const LEFT_BUTTON: u32 = 0;
const RIGHT_BUTTON: u32 = 1;
const MIDDLE_BUTTON: u32 = 2;

/// The buttons of the mouse since the last look at the current event.
#[derive(Default)]
struct Buttons {
    has_click: bool,
    has_right_press: bool,
}

struct Request {
    window: String,
    run: Box<dyn FnOnce() + Send>,
}

#[derive(Default)]
struct Press {
    /// The label of the window that got it. A press on anything else has none, and a press that counted has none any
    /// more.
    window: Option<String>,
    /// The uptime of the Mac at the event. It never goes back, so no event counts again.
    time: f64,
    buttons: Buttons,
    /// The window whose context menu opened last. The menu is a window of its own.
    menu_window: Option<String>,
    /// What the pages asked for since the last look at the current event.
    requests: Vec<Request>,
}

/// The newest press that the app got.
#[derive(Default)]
pub struct LastPress(Mutex<Press>);

impl LastPress {
    pub fn save(&self, time: f64, window: Option<String>) {
        if self.is_new(time) {
            let mut press = self.lock();

            press.window = window;
            press.time = time;
            press.menu_window = None;
        }
    }

    /// Takes the press on a window, so that it counts for one thing alone.
    pub fn take(&self, window: &str) -> bool {
        let mut press = self.lock();

        press
            .window
            .take_if(|pressed| pressed == window)
            .is_some_and(|_| read_uptime() - press.time < PRESS_LIMIT)
    }

    /// Uses up each press until a time.
    fn clear(&self, time: f64) {
        let mut press = self.lock();

        press.window = None;
        press.time = press.time.max(time);
        press.buttons = Buttons::default();
        press.menu_window = None;
    }

    fn is_new(&self, time: f64) -> bool {
        time > self.lock().time
    }

    fn note_button(&self, button: u32, state: ElementState) {
        let mut press = self.lock();

        match (button, state) {
            (LEFT_BUTTON | MIDDLE_BUTTON, ElementState::Released) => press.buttons.has_click = true,
            (RIGHT_BUTTON, ElementState::Pressed) => press.buttons.has_right_press = true,
            _ => {}
        }
    }

    fn take_buttons(&self) -> Buttons {
        mem::take(&mut self.lock().buttons)
    }

    /// An assistive tool can press with no event. Then the count of `WebKit` is enough, as each request had it.
    fn answer_requests(&self, has_assistive_tool: impl Fn() -> bool) {
        let requests = mem::take(&mut self.lock().requests);

        for Request { window, run } in requests {
            if self.take(&window) || has_assistive_tool() {
                run();
            } else {
                log::warn!("The app refused a page that asked without a press");
            }
        }
    }

    fn lock(&self) -> MutexGuard<'_, Press> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Tells `LastPress` each button of the mouse. `watch` sees only the newest event, and macOS can send others right after
/// a click.
pub struct ButtonWatch(pub AppHandle);

impl PluginBuilder<EventLoopMessage> for ButtonWatch {
    type Plugin = Self;

    fn build(self, _: Context<EventLoopMessage>) -> Self {
        self
    }
}

impl Plugin<EventLoopMessage> for ButtonWatch {
    fn on_event(
        &mut self,
        event: &Event<'_, Message<EventLoopMessage>>,
        _: &EventLoopWindowTarget<Message<EventLoopMessage>>,
        _: &EventLoopProxy<Message<EventLoopMessage>>,
        _: &mut ControlFlow,
        _: EventLoopIterationContext<'_, EventLoopMessage>,
        _: &WebContextStore,
    ) -> bool {
        if let Event::DeviceEvent {
            event: DeviceEvent::Button { button, state, .. },
            ..
        } = event
        {
            self.0.state::<LastPress>().note_button(*button, *state);
        }

        false
    }
}

/// Runs a request of a page, but only after a press on its window. The request can arrive before the app looked at the
/// press, so it waits for the next look.
pub fn run_after_press<R: Runtime>(
    app: &AppHandle<R>,
    window: &str,
    run: impl FnOnce() + Send + 'static,
) {
    app.state::<LastPress>().lock().requests.push(Request {
        window: window.to_owned(),
        run: Box::new(run),
    });
}

/// Takes the press on a window for a command of its page. The command can arrive before the app looked at the press, so
/// it looks once itself.
///
/// `WebKit` asks for no press before a command, so an assistive tool needs one that macOS tells the app: Return, Space or
/// a click.
pub async fn take<R: Runtime>(app: &AppHandle<R>, window: &str) -> bool {
    if app.state::<LastPress>().take(window) {
        return true;
    }

    let (answer, answered) = oneshot::channel();
    let looking = app.clone();
    let window = window.to_owned();

    let asked = app.run_on_main_thread(move || {
        if let Some((main, event)) = find_event() {
            read_event(&looking, main, &event);
        }

        // Nobody waits any more when the command ended.
        let _ = answer.send(looking.state::<LastPress>().take(&window));
    });

    asked.is_ok() && answered.await.unwrap_or(false)
}

/// Reads the event that the app handled just now, and answers the requests of the pages. It runs on the main thread
/// after each event, or after some that came at once. An event stays the current one until the next.
pub fn watch<R: Runtime>(app: &AppHandle<R>) {
    if let Some((main, event)) = find_event() {
        read_event(app, main, &event);
    }

    app.state::<LastPress>().answer_requests(has_assistive_tool);
}

fn read_event<R: Runtime>(app: &AppHandle<R>, main: MainThreadMarker, event: &NSEvent) {
    let last = app.state::<LastPress>();
    let buttons = last.take_buttons();

    if !last.is_new(event.timestamp()) {
        return;
    }

    if buttons.has_right_press || is_control_click(event) {
        last.lock().menu_window = event
            .window(main)
            .and_then(|window| find_label(app, &window, main));

        return;
    }

    if !buttons.has_click && !is_press(event) {
        return;
    }

    // A click makes its window the key one, and the event after it can belong to another window.
    let window = if buttons.has_click && !is_click(event) {
        NSApplication::sharedApplication(main)
            .keyWindow()
            .or_else(|| event.window(main))
    } else {
        event.window(main)
    };

    // A sheet is a window of its own too, and no page of the app is in it.
    let label = window.and_then(|window| {
        if window.level() == NSPopUpMenuWindowLevel {
            last.lock().menu_window.clone()
        } else {
            find_label(app, &window, main)
        }
    });

    last.save(event.timestamp(), label);
}

fn find_label<R: Runtime>(
    app: &AppHandle<R>,
    pressed: &NSWindow,
    main: MainThreadMarker,
) -> Option<String> {
    app.webview_windows()
        .into_iter()
        .find(|(_, window)| native_window::find(window, main).as_deref() == Some(pressed))
        .map(|(label, _)| label)
}

/// Uses up the press on an item of the menu bar, also by its keys. Such an item can run a script in a board.
pub fn use_up<R: Runtime>(app: &AppHandle<R>) {
    let time = find_event().map_or(0.0, |(_, event)| event.timestamp());

    app.state::<LastPress>().clear(time);
}

fn find_event() -> Option<(MainThreadMarker, Retained<NSEvent>)> {
    let main = MainThreadMarker::new()?;

    Some((main, NSApplication::sharedApplication(main).currentEvent()?))
}

/// The clock of the events.
pub fn read_uptime() -> f64 {
    NSProcessInfo::processInfo().systemUptime()
}

/// Whether `VoiceOver` or Switch Control runs.
fn has_assistive_tool() -> bool {
    let workspace = NSWorkspace::sharedWorkspace();

    workspace.isVoiceOverEnabled() || workspace.isSwitchControlEnabled()
}

fn is_click(event: &NSEvent) -> bool {
    matches!(
        event.r#type(),
        NSEventType::LeftMouseUp | NSEventType::OtherMouseUp
    )
}

/// A click on a page also comes from `ButtonWatch`. A click in a menu comes only from here.
fn is_press(event: &NSEvent) -> bool {
    match event.r#type() {
        NSEventType::LeftMouseUp => true,
        NSEventType::KeyDown => KEYS.contains(&event.keyCode()),
        _ => false,
    }
}

/// A click with Control opens the context menu too.
fn is_control_click(event: &NSEvent) -> bool {
    event.r#type() == NSEventType::LeftMouseDown
        && event
            .modifierFlags()
            .contains(NSEventModifierFlags::Control)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use tauri::test::{MockRuntime, mock_app};
    use tauri::{App, Manager};

    use super::{LastPress, read_uptime, run_after_press};

    const BOARD: &str = "board-1";

    fn press(last: &LastPress, time: f64) {
        last.save(time, Some(BOARD.to_owned()));
    }

    #[test]
    fn counts_an_event_once_also_after_an_older_one() {
        let last = LastPress::default();
        let now = read_uptime();

        press(&last, now);

        assert!(last.take(BOARD));

        // The older event is the current one again, and then the newer one.
        press(&last, now - 1.0);
        press(&last, now);

        assert!(!last.take(BOARD));
    }

    #[test]
    fn takes_no_event_from_long_ago() {
        let last = LastPress::default();

        press(&last, read_uptime() - 3.0);

        assert!(!last.take(BOARD));
    }

    #[test]
    fn counts_the_keys_of_a_menu_item_for_no_board() {
        let last = LastPress::default();
        let now = read_uptime();

        press(&last, now);
        last.clear(now);
        // The event stays the current one after the item ran.
        press(&last, now);

        assert!(!last.take(BOARD));
    }

    /// An app, a page that asks it for something, and the number of its answers.
    fn open_app() -> (App<MockRuntime>, impl Fn(&str), Arc<AtomicUsize>) {
        let app = mock_app();
        let handle = app.handle().clone();
        let answers = Arc::new(AtomicUsize::new(0));
        let count = Arc::clone(&answers);

        app.manage(LastPress::default());

        let ask = move |window: &str| {
            let answers = Arc::clone(&answers);

            run_after_press(&handle, window, move || {
                answers.fetch_add(1, Ordering::Relaxed);
            });
        };

        (app, ask, count)
    }

    #[test]
    fn answers_one_request_of_a_page_for_each_press_on_its_window() {
        let (app, ask, count) = open_app();
        let last = app.state::<LastPress>();

        let count_answers = || {
            last.answer_requests(|| false);

            count.load(Ordering::Relaxed)
        };

        ask(BOARD);

        assert_eq!(count_answers(), 0, "without a press");

        press(&last, read_uptime());

        assert_eq!(count_answers(), 0, "for a request from before the press");

        ask("board-2");

        assert_eq!(count_answers(), 0, "in another window");

        ask(BOARD);
        ask(BOARD);

        assert_eq!(count_answers(), 1, "for two requests after one press");
    }

    #[test]
    fn answers_the_requests_of_a_person_with_an_assistive_tool_without_an_event() {
        let (app, ask, count) = open_app();

        ask(BOARD);
        app.state::<LastPress>().answer_requests(|| true);

        assert_eq!(count.load(Ordering::Relaxed), 1);
    }
}
