//! The SF Symbols that a page of the window can show. The system draws them at run time, because Apple
//! licenses them for apps on its own platforms only, never for a web page or a file of ours.

use std::fmt::Write;
use std::sync::LazyLock;

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use objc2::rc::Retained;
use objc2_app_kit::{NSBitmapImageRep, NSImage, NSImageSymbolConfiguration};
use objc2_core_graphics::{CGDataProvider, CGImage, CGImageAlphaInfo, CGImageByteOrderInfo};
use objc2_foundation::{NSBundle, NSData, NSSize, NSString};

/// The symbols of the board itself and of the start page. A page gets them before its first picture.
/// macOS 14 has each one, and Apple restricts none of them to one product, as it does with `iphone`.
const NAMES: [&str; 43] = [
    "arrow.counterclockwise",
    "arrow.down.right.and.arrow.up.left",
    "arrow.triangle.branch",
    "arrow.up",
    "arrow.up.and.down",
    "arrow.up.left.and.arrow.down.right",
    "arrow.up.left.and.down.right.magnifyingglass",
    "arrow.up.right",
    "bubble.left",
    "character.cursor.ibeam",
    "checkmark",
    "checkmark.circle",
    "chevron.down",
    "chevron.left",
    "chevron.right",
    "chevron.up",
    "chevron.up.chevron.down",
    "circle.lefthalf.filled",
    "cursorarrow",
    "doc.on.doc",
    "ellipsis",
    "exclamationmark.triangle",
    "folder",
    "gearshape",
    "hand.raised",
    "keyboard.fill",
    "laptopcomputer",
    "line.3.horizontal.decrease",
    "macwindow",
    "magnifyingglass",
    "megaphone",
    "minus",
    "moon",
    "person.fill",
    "play",
    "plus",
    "rectangle.3.group.fill",
    "server.rack",
    "sidebar.left",
    "sun.max",
    "terminal.fill",
    "tray",
    "xmark",
];

/// What macOS itself knows about its symbols. No API answers it.
const SYMBOL_BUNDLE: &str = "/System/Library/CoreServices/CoreGlyphs.bundle";

/// Holds a sentence for each symbol that may stand only for one product or service, most of them of Apple.
/// The SF Symbols app shows the same sentence.
const RESTRICTIONS: &str = "symbol_restrictions";

/// Holds the present name of each symbol that had another one.
const RENAMED_SYMBOLS: &str = "name_aliases";

/// The longest name in macOS 27 has 100 characters.
const LONGEST_NAME: usize = 200;

/// The side of a picture: 20 points of the page at 4 pixels each. A screen of 2x needs them all when
/// the page zoom is 200%.
const PICTURE_SIDE_PIXELS: u8 = 80;

/// 13 points of the page, the size of the system's text, at 4 pixels each.
const SYMBOL_SIZE_PIXELS: f64 = 52.0;

/// The side of a picture, less one pixel at each edge for the rounding of a size.
const LONGEST_SYMBOL_SIDE_PIXELS: f64 = 78.0;

/// The value of `NSFontWeightMedium`. The binding to the constant itself is unsafe.
const MEDIUM_WEIGHT: f64 = 0.23;

/// A CSS rule with one variable per symbol, such as `--symbol-chevron-right`. macOS draws the symbols once,
/// for the first window.
pub static SYMBOL_RULE: LazyLock<String> = LazyLock::new(write_symbol_rule);

fn write_symbol_rule() -> String {
    let mut variables = String::new();

    for name in NAMES {
        let Some(picture) = draw_as_css(name) else {
            log::warn!("The app has no picture of the symbol {name}");

            continue;
        };

        let variable = name.replace('.', "-");
        let _ = write!(variables, "--symbol-{variable}:{picture};");
    }

    format!(":root{{{variables}}}")
}

/// Draws the symbol as a CSS image. A board can send any text as the name. It gets nothing for a name that
/// macOS does not have, and for a symbol that Apple restricts to one product.
pub fn draw_named(name: &str) -> Option<String> {
    if !is_symbol_name(name) || is_restricted(name) {
        return None;
    }

    draw_as_css(name)
}

fn draw_as_css(name: &str) -> Option<String> {
    let data = BASE64_STANDARD.encode(draw(name)?);

    Some(format!("url(data:image/png;base64,{data})"))
}

/// Words of letters and digits with a dot between them.
fn is_symbol_name(name: &str) -> bool {
    name.len() <= LONGEST_NAME
        && name.split('.').all(|word| {
            !word.is_empty() && word.bytes().all(|letter| letter.is_ascii_alphanumeric())
        })
}

/// Asks the list of this macOS, so it knows the newest symbols too. Without the list, each symbol counts as
/// restricted.
fn is_restricted(name: &str) -> bool {
    let Some(bundle) = NSBundle::bundleWithPath(&NSString::from_str(SYMBOL_BUNDLE)) else {
        return true;
    };

    let table = NSString::from_str(RESTRICTIONS);
    let file = bundle.pathForResource_ofType(Some(&table), Some(&NSString::from_str("strings")));

    if file.is_none() {
        return true;
    }

    // A bundle answers with the key itself when a table does not have it.
    let present_name = bundle.localizedStringForKey_value_table(
        &NSString::from_str(name),
        None,
        Some(&NSString::from_str(RENAMED_SYMBOLS)),
    );

    bundle.localizedStringForKey_value_table(&present_name, None, Some(&table)) != present_name
}

/// Draws the symbol in the middle of a transparent square, as a PNG file. `AppKit` itself writes a symbol
/// as pixels too, also into a PDF, and there in the size of a screen of 1x.
fn draw(name: &str) -> Option<Vec<u8>> {
    let symbol = NSImage::imageWithSystemSymbolName_accessibilityDescription(
        &NSString::from_str(name),
        None,
    )?;

    let image = resize_to_fit(&symbol)?;
    let bitmap = find_bitmap(&*image.TIFFRepresentation()?, image.size())?;
    let bytes = CGDataProvider::data(CGImage::data_provider(Some(&bitmap)).as_deref())?.to_vec();
    let width = CGImage::width(Some(&bitmap));
    let height = CGImage::height(Some(&bitmap));
    let side = usize::from(PICTURE_SIDE_PIXELS);
    let left = side.checked_sub(width)? / 2;
    let top = side.checked_sub(height)? / 2;
    let mut pixels = vec![[0, 0]; side * side];

    for (row, colors) in bytes
        .chunks(CGImage::bytes_per_row(Some(&bitmap)))
        .take(height)
        .enumerate()
    {
        for (column, [_, _, _, opacity]) in colors.as_chunks().0.iter().take(width).enumerate() {
            pixels[(top + row) * side + left + column] = [0, *opacity];
        }
    }

    write_png(pixels.as_flattened()).ok()
}

/// Finds the bitmap with one pixel per point. The file holds others too, such as one of 2x and one of 3x.
fn find_bitmap(tiff: &NSData, size: NSSize) -> Option<Retained<CGImage>> {
    let bitmap = NSBitmapImageRep::imageRepsWithData(tiff)
        .into_iter()
        .filter_map(|bitmap| bitmap.downcast::<NSBitmapImageRep>().ok())
        .find(|bitmap| {
            has_one_pixel_per_point(bitmap.pixelsWide(), size.width)
                && has_one_pixel_per_point(bitmap.pixelsHigh(), size.height)
        })?
        .CGImage()?;

    has_opacity_in_fourth_byte(&bitmap).then_some(bitmap)
}

/// A size can have a part of a point, which gets a pixel of its own.
fn has_one_pixel_per_point(pixels: isize, points: f64) -> bool {
    i32::try_from(pixels).is_ok_and(|pixels| (f64::from(pixels) - points).abs() < 1.0)
}

/// `AppKit` picks the format of the bitmap, and the call that asks for one is unsafe.
fn has_opacity_in_fourth_byte(bitmap: &CGImage) -> bool {
    let bitmap = Some(bitmap);

    CGImage::bits_per_component(bitmap) == 8
        && CGImage::bits_per_pixel(bitmap) == 32
        && CGImage::alpha_info(bitmap) == CGImageAlphaInfo::PremultipliedLast
        && CGImage::byte_order_info(bitmap) == CGImageByteOrderInfo::OrderDefault
}

/// Gives the symbol its weight and size. A wide one, such as `person.3`, gets smaller.
fn resize_to_fit(symbol: &NSImage) -> Option<Retained<NSImage>> {
    let image = resize(symbol, SYMBOL_SIZE_PIXELS)?;
    let size = image.size();
    let longest = size.width.max(size.height);

    if longest <= LONGEST_SYMBOL_SIDE_PIXELS {
        return Some(image);
    }

    resize(
        symbol,
        SYMBOL_SIZE_PIXELS * LONGEST_SYMBOL_SIDE_PIXELS / longest,
    )
}

fn resize(symbol: &NSImage, point_size: f64) -> Option<Retained<NSImage>> {
    symbol.imageWithSymbolConfiguration(
        &NSImageSymbolConfiguration::configurationWithPointSize_weight(point_size, MEDIUM_WEIGHT),
    )
}

fn write_png(pixels: &[u8]) -> Result<Vec<u8>, png::EncodingError> {
    let mut file = Vec::new();
    let mut encoder = png::Encoder::new(
        &mut file,
        PICTURE_SIDE_PIXELS.into(),
        PICTURE_SIDE_PIXELS.into(),
    );

    encoder.set_color(png::ColorType::GrayscaleAlpha);
    encoder.set_compression(png::Compression::Fast);
    encoder.write_header()?.write_image_data(pixels)?;

    Ok(file)
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use objc2::rc::Retained;
    use objc2_app_kit::{NSBitmapImageRep, NSImage, NSImageRep};
    use objc2_core_graphics::CGImage;
    use objc2_foundation::{NSArray, NSString};

    use super::{
        NAMES, PICTURE_SIDE_PIXELS, draw, draw_named, find_bitmap, resize_to_fit, write_symbol_rule,
    };

    /// The opacity of each pixel, row by row.
    fn read_opacities(picture: &[u8]) -> Vec<u8> {
        let mut reader = png::Decoder::new(Cursor::new(picture))
            .read_info()
            .expect("reads the picture");

        let mut pixels = vec![0; reader.output_buffer_size().expect("knows the size")];
        let frame = reader.next_frame(&mut pixels).expect("reads the pixels");

        assert_eq!(
            (frame.width, frame.height),
            (PICTURE_SIDE_PIXELS.into(), PICTURE_SIDE_PIXELS.into())
        );

        pixels.iter().skip(1).step_by(2).copied().collect()
    }

    fn load_symbol(name: &str) -> Retained<NSImage> {
        let symbol = NSImage::imageWithSystemSymbolName_accessibilityDescription(
            &NSString::from_str(name),
            None,
        );

        resize_to_fit(&symbol.expect("knows the symbol")).expect("resizes the symbol")
    }

    fn read_bitmaps(image: &NSImage) -> Vec<Retained<NSImageRep>> {
        let tiff = image.TIFFRepresentation().expect("writes the symbol");

        NSBitmapImageRep::imageRepsWithData(&tiff).to_vec()
    }

    /// What macOS gave for the symbol. It differs with the version of macOS and the scale of the screen.
    fn describe_source(name: &str) -> String {
        let image = load_symbol(name);
        let size = image.size();

        let bitmaps: Vec<String> = read_bitmaps(&image)
            .into_iter()
            .filter_map(|bitmap| bitmap.downcast::<NSBitmapImageRep>().ok())
            .map(|bitmap| {
                format!(
                    "{}x{} pixels, {} bits per pixel, {:?}",
                    bitmap.pixelsWide(),
                    bitmap.pixelsHigh(),
                    bitmap.bitsPerPixel(),
                    bitmap.bitmapFormat()
                )
            })
            .collect();

        format!(
            "{name} has {}x{} points and {} bitmaps: {}",
            size.width,
            size.height,
            bitmaps.len(),
            bitmaps.join("; ")
        )
    }

    #[test]
    fn gives_the_page_a_variable_for_each_symbol() {
        let rule = write_symbol_rule();

        for name in NAMES {
            let variable = format!("--symbol-{}:url(data:image/png", name.replace('.', "-"));

            assert!(rule.contains(&variable), "{}", describe_source(name));
        }
    }

    #[test]
    fn draws_a_symbol_that_the_app_does_not_list() {
        assert!(!NAMES.contains(&"tortoise"));

        let picture = draw_named("tortoise").expect("draws the symbol");

        assert!(picture.starts_with("url(data:image/png;base64,"));
    }

    #[test]
    fn draws_nothing_for_a_name_that_macos_does_not_have() {
        let long = "a".repeat(5_000);

        for name in [
            "no.such.symbol",
            "",
            ".",
            "house.",
            "house);}",
            "../house",
            &long,
        ] {
            assert_eq!(draw_named(name), None, "{name}");
        }
    }

    #[test]
    fn draws_no_symbol_that_apple_allows_only_for_one_of_its_products() {
        // The last two are earlier names, of `apple.logo` and `vision.pro`.
        for name in ["iphone", "icloud", "applelogo", "visionpro"] {
            assert!(draw(name).is_some(), "macOS has no {name}");
            assert_eq!(draw_named(name), None, "{name}");
        }
    }

    #[test]
    fn lists_no_symbol_that_apple_allows_only_for_one_of_its_products() {
        for name in NAMES {
            assert!(draw_named(name).is_some(), "{name}");
        }
    }

    #[test]
    fn draws_a_symbol_solid_in_the_middle() {
        let side = usize::from(PICTURE_SIDE_PIXELS);
        let opacities = read_opacities(&draw("plus").expect("draws the symbol"));
        let source = describe_source("plus");

        let columns: Vec<usize> = (0..opacities.len())
            .filter(|index| opacities[*index] > 127)
            .map(|index| index % side)
            .collect();

        let left = columns.iter().min().expect("has a left edge");
        let right = side - 1 - columns.iter().max().expect("has a right edge");
        let edges =
            format!("{left} pixels are free at the left and {right} at the right. {source}");

        assert_eq!(opacities.iter().max(), Some(&u8::MAX), "{edges}");
        assert!((10..30).contains(left), "{edges}");

        // On a screen of 1x, or with none, macOS rounds a symbol to whole points instead of half ones.
        // The symbol is then up to one pixel off the middle.
        assert!(left.abs_diff(right) <= 2, "{edges}");
    }

    /// A box around the widest symbol covers more than 60% of the picture, and `keyboard.fill` about 33%.
    #[test]
    fn draws_no_symbol_as_a_filled_box() {
        for name in NAMES {
            let opacities = read_opacities(&draw(name).expect("draws the symbol"));
            let opaque = opacities.iter().filter(|opacity| **opacity > 127).count();
            let percent = opaque * 100 / opacities.len();

            assert!(
                (1..50).contains(&percent),
                "{percent}% of the picture is opaque. {}",
                describe_source(name)
            );
        }
    }

    #[test]
    fn takes_the_bitmap_with_one_pixel_per_point() {
        let image = load_symbol("plus");
        let mut bitmaps = read_bitmaps(&image);
        let source = describe_source("plus");

        bitmaps.reverse();

        let file = NSBitmapImageRep::TIFFRepresentationOfImageRepsInArray(
            &NSArray::from_retained_slice(&bitmaps),
        )
        .expect("writes the bitmaps");

        let bitmap = find_bitmap(&file, image.size()).expect("finds the bitmap");
        let smallest = bitmaps.last().expect("has a bitmap").pixelsWide();

        assert_eq!(
            isize::try_from(CGImage::width(Some(&bitmap))),
            Ok(smallest),
            "{source}"
        );

        let larger = NSBitmapImageRep::TIFFRepresentationOfImageRepsInArray(
            &NSArray::from_retained_slice(&bitmaps[..1]),
        )
        .expect("writes the bitmap");

        assert!(find_bitmap(&larger, image.size()).is_none(), "{source}");
    }
}
