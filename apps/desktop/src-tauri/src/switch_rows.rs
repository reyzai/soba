//! The switches in a sheet of the app, each one with its name and a sentence about it.

use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{
    NSAccessibility, NSColor, NSControlStateValueOff, NSControlStateValueOn, NSFont, NSSwitch,
    NSTextField, NSView,
};
use objc2_foundation::{NSPoint, NSRect, NSSize, NSString};

/// A sheet gives its text this width.
const WIDTH: f64 = 292.0;
/// The label of `AppKit` begins this far inside of its frame, and the switch ends there.
const MARGIN: f64 = 4.0;
const TITLE_HEIGHT: f64 = 17.0;
const TITLE_GAP: f64 = 6.0;
const ROW_GAP: f64 = 14.0;

const TITLE_SIZE: f64 = 13.0;
const TEXT_SIZE: f64 = 11.0;
/// The weight of `NSFontWeightSemibold`.
const SEMIBOLD: f64 = 0.3;

pub struct Switch {
    pub title: &'static str,
    pub text: &'static str,
    pub is_on: bool,
}

/// The rows as one view, and the switches in it.
pub struct SwitchRows {
    pub view: Retained<NSView>,
    switches: Vec<Retained<NSSwitch>>,
}

impl SwitchRows {
    pub fn new(rows: &[Switch], main: MainThreadMarker) -> Self {
        let view = NSView::new(main);
        let mut switches = Vec::new();
        let mut top = 0.0;

        // The origin of a view is at its lower left corner, so the last row comes first.
        for row in rows.iter().rev() {
            let text = write_text(row.text, main);
            let text_height = text.intrinsicContentSize().height.ceil();
            let title_bottom = top + text_height + TITLE_GAP;
            let switch = write_switch(row, main);
            let size = switch.frame().size;

            text.setFrame(NSRect::new(
                NSPoint::new(MARGIN, top),
                NSSize::new(WIDTH, text_height),
            ));

            let title = write_title(row.title, main);

            title.setFrame(NSRect::new(
                NSPoint::new(MARGIN, title_bottom),
                NSSize::new(WIDTH - size.width, TITLE_HEIGHT),
            ));

            // The switch is higher than the title, and stands in the middle of it.
            switch.setFrameOrigin(NSPoint::new(
                MARGIN + WIDTH - size.width,
                title_bottom - (size.height - TITLE_HEIGHT) / 2.0,
            ));

            view.addSubview(&title);
            view.addSubview(&text);
            view.addSubview(&switch);
            switches.insert(0, switch);

            top = title_bottom + TITLE_HEIGHT + ROW_GAP;
        }

        view.setFrameSize(NSSize::new(
            MARGIN + WIDTH + MARGIN,
            (top - ROW_GAP).max(0.0),
        ));

        Self { view, switches }
    }

    /// Whether each switch is on, in the order of the rows.
    pub fn read(&self) -> Vec<bool> {
        self.switches
            .iter()
            .map(|switch| switch.state() == NSControlStateValueOn)
            .collect()
    }
}

fn write_title(title: &str, main: MainThreadMarker) -> Retained<NSTextField> {
    let label = NSTextField::labelWithString(&NSString::from_str(title), main);

    label.setFont(Some(&NSFont::systemFontOfSize_weight(TITLE_SIZE, SEMIBOLD)));

    label
}

fn write_text(text: &str, main: MainThreadMarker) -> Retained<NSTextField> {
    let label = NSTextField::wrappingLabelWithString(&NSString::from_str(text), main);

    label.setFont(Some(&NSFont::systemFontOfSize(TEXT_SIZE)));
    label.setTextColor(Some(&NSColor::secondaryLabelColor()));
    label.setSelectable(false);
    label.setPreferredMaxLayoutWidth(WIDTH);

    label
}

fn write_switch(row: &Switch, main: MainThreadMarker) -> Retained<NSSwitch> {
    let switch = NSSwitch::new(main);

    switch.setState(if row.is_on {
        NSControlStateValueOn
    } else {
        NSControlStateValueOff
    });
    switch.setAccessibilityLabel(Some(&NSString::from_str(row.title)));
    switch.setAccessibilityHelp(Some(&NSString::from_str(row.text)));
    switch.sizeToFit();

    switch
}
