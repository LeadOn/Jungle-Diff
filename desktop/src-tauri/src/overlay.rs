//! In-game overlays: three small windows over the game (the imposed build, a kill drop, an item outside the
//! build), each drawn by the site's `/overlay/{kind}` page. The main window pushes what the API said about the
//! game in progress (`desktop_overlay_push`); this side keeps the last push, hands it to the overlays
//! (`jd://overlay`) and remembers where the player put them and how faint they are at rest (`overlays.json`).
//!
//! During a game every click, left or right, goes through them to League: they never take the mouse by
//! themselves. The mouse is followed from here instead (`spawn_tracker`): an overlay under the cursor is told it is
//! hovered (its page opens it up and shows it fully), and a left click on one it opened lets the player move and resize it —
//! that window alone then takes the mouse until the cursor leaves it (or a right click), when its place is kept
//! and the focus goes back to the game. `/desktop` also offers a placement of all three at once
//! (`desktop_overlay_arrange`), with a preview of the two that only show when needed.
//!
//! What can be hovered is what each page draws: it reports that area at rest and once open
//! (`desktop_overlay_hit`), or none when it shows nothing, so an empty overlay — or the empty part of a window — is
//! never in the way.
//!
//! An opened card has a small close button (from 1.3.0): a click on it hides that overlay until the next game
//! (`dismissed` in the state), without turning it off. The windows still let that click through, so the page
//! reports where the button sits with its open area, and the click is told apart here like a move.
//!
//! The windows are opened at the first game that shows something (or the first placement), never before: a
//! player who does not play NuzLoL never gets one. They then stay open, transparent when there is nothing to
//! show, so that nothing is ever shown or hidden during a game: showing a window can take the focus from it.

use crate::model::{OverlayState, OVERLAY_KINDS};
use crate::Shared;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, WebviewUrl, WebviewWindowBuilder};

pub const EVENT: &str = "jd://overlay";
/// Far above what the page pushes (the API's answer about one game): only there to refuse anything else.
const MAX_PAYLOAD_BYTES: usize = 64 * 1024;
const MIN_WIDTH: f64 = 160.0;
const MIN_HEIGHT: f64 = 64.0;
/// How much of an overlay shows while the mouse is elsewhere, until the player picks another value on `/desktop`.
pub const DEFAULT_IDLE_OPACITY: f64 = 0.3;
const MIN_IDLE_OPACITY: f64 = 0.1;
/// How often the mouse is read while an overlay shows something: often enough for the hover to feel immediate.
const TRACK_EVERY: Duration = Duration::from_millis(50);
/// The cursor has to rest this many ticks on an overlay before it opens (100 to 150 ms): a mouse swept across the
/// screen in a fight does not open everything it crosses. Leaving closes it at once.
const HOVER_TICKS: u8 = 3;
/// How often otherwise (outside a game, or nothing on screen): only to notice that something shows.
const IDLE_EVERY: Duration = Duration::from_millis(300);
/// The windows only move when the player moves them: their places are read again this often, and at every tick
/// of a move.
const RECTS_EVERY: Duration = Duration::from_millis(500);

/// Where an overlay sits, in logical pixels.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Place {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// The part of an overlay its page draws, in logical pixels from the window's top-left corner.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct Hit {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Hit {
    fn valid(&self) -> bool {
        let values = [self.x, self.y, self.width, self.height];
        values.iter().all(|value| value.is_finite() && (-1.0..=20_000.0).contains(value)) && self.width > 0.0 && self.height > 0.0
    }
}

/// What `overlays.json` keeps.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Saved {
    #[serde(default)]
    places: BTreeMap<String, Place>,
    /// Kinds the player turned off.
    #[serde(default)]
    hidden: Vec<String>,
    /// The opacity at rest, when the player changed it.
    #[serde(default)]
    idle_opacity: Option<f64>,
}

/// What the mouse does over the overlays, followed between two ticks of the tracker.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Pointer {
    /// The overlay under the cursor (or being moved).
    hovered: Option<&'static str>,
    /// The overlay a left click made movable: it takes the mouse until the cursor leaves it.
    moving: Option<&'static str>,
    left_was_down: bool,
    right_was_down: bool,
    /// The overlay under the cursor when the left button went down: a click is a press and a release on it.
    pressed_on: Option<&'static str>,
    /// The left button went down on an opened card's close button.
    pressed_close: bool,
    /// The overlay under the cursor at the last tick, and for how many ticks in a row.
    last_over: Option<&'static str>,
    over_ticks: u8,
    /// The window that had the focus when a move started (the game), given it back when the move ends.
    foreground: isize,
}

/// What an overlay's page draws, as it last reported it: at rest, and opened up with its close button.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Drawn {
    rest: Option<Hit>,
    open: Option<Hit>,
    close: Option<Hit>,
}

/// How an overlay stands at one tick of the tracker.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Zone {
    /// Compact: only what the page draws at rest can be hovered.
    Rest,
    /// Opened up by the mouse: what it draws open, and at rest (the card opens from it), keeps it open.
    Open,
    /// Being moved: the whole window takes the mouse.
    Moving,
}

/// The mouse buttons at one tick.
#[derive(Clone, Copy, Debug, Default)]
struct Buttons {
    left: bool,
    right: bool,
}

#[derive(Default)]
struct Inner {
    payload: Option<Value>,
    arranging: bool,
    saved: Saved,
    pointer: Pointer,
    drawn: BTreeMap<&'static str, Drawn>,
    /// The overlays closed by the player for the game in progress (`dismissed_in`), back at the next one.
    dismissed: BTreeSet<&'static str>,
    dismissed_in: Option<String>,
}

pub struct Overlays {
    path: Option<PathBuf>,
    inner: Mutex<Inner>,
    /// Held while the windows are opened: two pushes, or a push and a placement, would otherwise both see a window
    /// missing and build it twice (the second build fails on the label). Never taken by the main thread.
    opening: Mutex<()>,
    /// Held while `overlays.json` is written, so saves land one after the other, each with the latest settings.
    saving: Mutex<()>,
}

impl Overlays {
    pub fn load(path: Option<PathBuf>) -> Self {
        let saved = path
            .as_ref()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .and_then(|text| {
                serde_json::from_str::<Saved>(&text)
                    .map_err(|error| eprintln!("[desktop] overlays.json unreadable, overlay settings reset: {error}"))
                    .ok()
            })
            .unwrap_or_default();
        Self { path, inner: Mutex::new(Inner { saved, ..Inner::default() }), opening: Mutex::new(()), saving: Mutex::new(()) }
    }

    pub fn state(&self) -> OverlayState {
        let inner = self.inner.lock().expect("overlay lock");
        OverlayState {
            payload: inner.payload.clone(),
            arranging: inner.arranging,
            enabled: OVERLAY_KINDS
                .iter()
                .filter(|kind| !inner.saved.hidden.iter().any(|hidden| hidden == *kind))
                .map(|kind| kind.to_string())
                .collect(),
            hovered: inner.pointer.hovered.map(str::to_string),
            moving: inner.pointer.moving.map(str::to_string),
            idle_opacity: idle_opacity(&inner.saved),
            dismissed: inner.dismissed.iter().map(|kind| kind.to_string()).collect(),
        }
    }

    /// Writes the settings as they stand now. Saves are serialised and each reads the latest settings under its
    /// turn, so an older one can never land last; the file is written beside and renamed over, so a write cut short
    /// leaves the previous settings, never a truncated file that would reset them all.
    fn save(&self) {
        let Some(path) = &self.path else { return };
        let _turn = self.saving.lock().expect("overlay save lock");
        let saved = self.inner.lock().expect("overlay lock").saved.clone();
        if let Err(error) = write_atomically(path, &saved) {
            eprintln!("[desktop] overlays.json not saved: {error}");
        }
    }
}

fn write_atomically(path: &std::path::Path, saved: &Saved) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let text = serde_json::to_string_pretty(saved).map_err(std::io::Error::other)?;
    let partial = path.with_extension("json.tmp");
    std::fs::write(&partial, text)?;
    std::fs::rename(&partial, path)
}

fn idle_opacity(saved: &Saved) -> f64 {
    saved
        .idle_opacity
        .filter(|opacity| opacity.is_finite())
        .map(|opacity| opacity.clamp(MIN_IDLE_OPACITY, 1.0))
        .unwrap_or(DEFAULT_IDLE_OPACITY)
}

fn label(kind: &str) -> String {
    format!("overlay-{kind}")
}

/// The overlay a window label names (`overlay-build`), if it is one.
pub fn kind_of(label: &str) -> Option<&'static str> {
    let kind = label.strip_prefix("overlay-")?;
    OVERLAY_KINDS.iter().copied().find(|known| *known == kind)
}

fn title(kind: &str) -> &'static str {
    match kind {
        "build" => "Build imposé",
        "drop" => "Drop sur kill",
        _ => "Objet hors build",
    }
}

fn emit(shared: &Shared) {
    let _ = shared.app.emit(EVENT, shared.overlays.state());
}

/// Hands the overlays the game in progress as the API judged it, or `None` once it is over. A placement left
/// open ends when a game starts (the game needs its clicks); one started during the game stays until « Terminer »,
/// whatever the pushes that follow (one at least every 15 s). An overlay being moved when the game ends lets go.
/// The overlays closed during a game show again at the next one.
pub fn push(shared: &Shared, payload: Option<Value>) -> Result<(), String> {
    if let Some(value) = &payload {
        if value.to_string().len() > MAX_PAYLOAD_BYTES {
            return Err("Overlay payload too large".into());
        }
    }
    let shows = payload.is_some();
    let (stop_arranging, stop_moving) = {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        let starts = shows && game_id(inner.payload.as_ref()) != game_id(payload.as_ref());
        if shows {
            forget_dismissed(&mut inner, payload.as_ref());
        }
        inner.payload = payload;
        let stop = starts && inner.arranging;
        if stop {
            inner.arranging = false;
        }
        (stop, !shows && inner.pointer.moving.is_some())
    };
    if shows {
        open_windows(shared)?;
    }
    if stop_arranging {
        settle(shared);
    }
    if stop_moving {
        end_move(shared);
    }
    emit(shared);
    Ok(())
}

/// The overlays closed during another game than the one pushed show again.
fn forget_dismissed(inner: &mut Inner, payload: Option<&Value>) {
    if inner.dismissed_in.as_deref() != game_id(payload) {
        inner.dismissed.clear();
        inner.dismissed_in = None;
    }
}

/// The game a push is about (`gameId`, set by the page), to tell a game starting from one going on.
fn game_id(payload: Option<&Value>) -> Option<&str> {
    payload?.get("gameId")?.as_str()
}

/// Starts or ends the placement mode. Ending it keeps where the player left the overlays. Called with `false`
/// while one overlay is being moved (its own « Terminer »), it ends that move. Placing them shows the closed ones
/// again: all three are placed.
pub fn arrange(shared: &Shared, arranging: bool) -> Result<(), String> {
    let (was, moving) = {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        let was = std::mem::replace(&mut inner.arranging, arranging);
        let moving = inner.pointer.moving.is_some();
        if arranging {
            inner.dismissed.clear();
            // The placement takes the mouse for all three; a move in progress becomes part of it.
            let pointer = inner.pointer;
            inner.pointer = Pointer { left_was_down: pointer.left_was_down, right_was_down: pointer.right_was_down, ..Pointer::default() };
        }
        (was, moving)
    };
    if arranging {
        open_windows(shared)?;
        for kind in OVERLAY_KINDS {
            if let Some(window) = shared.app.get_webview_window(&label(kind)) {
                let _ = window.set_ignore_cursor_events(false);
            }
        }
    } else if was {
        settle(shared);
    } else if moving {
        end_move(shared);
    }
    emit(shared);
    Ok(())
}

/// Turns one overlay on or off. An overlay turned off keeps its window, empty and transparent.
pub fn enable(shared: &Shared, kind: &str, enabled: bool) -> Result<(), String> {
    if !OVERLAY_KINDS.contains(&kind) {
        return Err(format!("Unknown overlay {kind}"));
    }
    {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        inner.saved.hidden.retain(|hidden| hidden != kind);
        if !enabled {
            inner.saved.hidden.push(kind.to_string());
        }
    }
    shared.overlays.save();
    emit(shared);
    Ok(())
}

/// Sets how much of an overlay shows while the mouse is elsewhere (0.1 to 1).
pub fn set_idle_opacity(shared: &Shared, opacity: f64) -> Result<(), String> {
    if !opacity.is_finite() {
        return Err("Invalid opacity".into());
    }
    {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        inner.saved.idle_opacity = Some(opacity.clamp(MIN_IDLE_OPACITY, 1.0));
    }
    shared.overlays.save();
    emit(shared);
    Ok(())
}

/// Closes an overlay until the next game (`dismissed`), or shows it again: from the close button of its opened
/// card (the tracker), or from `/desktop`.
pub fn dismiss(shared: &Shared, kind: &str, dismissed: bool) -> Result<(), String> {
    let kind = OVERLAY_KINDS.iter().copied().find(|known| *known == kind).ok_or("Unknown overlay")?;
    {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        if dismissed {
            inner.dismissed_in = game_id(inner.payload.as_ref()).map(str::to_string);
            inner.dismissed.insert(kind);
        } else {
            inner.dismissed.remove(kind);
        }
    }
    emit(shared);
    Ok(())
}

/// What an overlay's page draws, at rest or `opened` up (with its close button, `close`, from 1.3.0), from that
/// overlay's own window: `None` when it shows nothing at all.
pub fn set_hit(shared: &Shared, window_label: &str, hit: Option<Hit>, opened: bool, close: Option<Hit>) -> Result<(), String> {
    let kind = kind_of(window_label).ok_or("Not an overlay")?;
    let mut inner = shared.overlays.inner.lock().expect("overlay lock");
    let hit = hit.filter(Hit::valid);
    #[cfg(debug_assertions)]
    eprintln!("[desktop] overlay {kind} {} covers {hit:?}", if opened { "open" } else { "at rest" });
    match hit {
        Some(hit) => {
            let drawn = inner.drawn.entry(kind).or_default();
            if opened {
                drawn.open = Some(hit);
                drawn.close = close.filter(Hit::valid);
            } else {
                drawn.rest = Some(hit);
            }
        }
        None => {
            inner.drawn.remove(kind);
        }
    }
    Ok(())
}

/// Puts every overlay back where it starts.
pub fn reset(shared: &Shared) -> Result<(), String> {
    {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        inner.saved.places.clear();
    }
    shared.overlays.save();
    for kind in OVERLAY_KINDS {
        if let Some(window) = shared.app.get_webview_window(&label(kind)) {
            let place = default_place(&shared.app, kind);
            let _ = window.set_size(LogicalSize::new(place.width, place.height));
            let _ = window.set_position(LogicalPosition::new(place.x, place.y));
        }
    }
    Ok(())
}

/// Opens the overlay windows not open yet (all of them the first time; one the player closed meanwhile).
fn open_windows(shared: &Shared) -> Result<(), String> {
    let _turn = shared.overlays.opening.lock().expect("overlay opening lock");
    let site: Url = crate::SITE_URL.parse().map_err(|e| format!("{e}"))?;
    for kind in OVERLAY_KINDS {
        let label = label(kind);
        if shared.app.get_webview_window(&label).is_some() {
            continue;
        }
        let (saved, arranging) = {
            let inner = shared.overlays.inner.lock().expect("overlay lock");
            (inner.saved.places.get(kind).copied(), inner.arranging)
        };
        let place = saved
            .filter(|place| on_screen(&shared.app, place))
            .unwrap_or_else(|| default_place(&shared.app, kind));
        let url = site.join(&format!("overlay/{kind}")).map_err(|e| format!("{e}"))?;
        let guard = site.clone();
        let window = WebviewWindowBuilder::new(&shared.app, &label, WebviewUrl::External(url))
            .title(format!("JungleDiff · {}", title(kind)))
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(true)
            .visible_on_all_workspaces(true)
            .skip_taskbar(true)
            .resizable(true)
            // Never takes the focus from the game when it opens.
            .focused(false)
            .inner_size(place.width.max(MIN_WIDTH), place.height.max(MIN_HEIGHT))
            .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
            .position(place.x, place.y)
            // The overlay pages only: they have no link to follow, and the capability `junglediff-overlay` matches
            // the whole site, so any other page of it loaded here would get its permissions.
            .on_navigation(move |url| url.origin() == guard.origin() && url.path().starts_with("/overlay/"))
            .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
            .build()
            .map_err(|e| format!("{e}"))?;
        // Every click goes through to the game, unless the player is placing them.
        let _ = window.set_ignore_cursor_events(!arranging);
        #[cfg(debug_assertions)]
        eprintln!("[desktop] overlay {kind} opened at {place:?}");
    }
    Ok(())
}

/// Keeps where the player left the overlays, and gives every click back to the game.
fn settle(shared: &Shared) {
    let mut places = BTreeMap::new();
    for kind in OVERLAY_KINDS {
        if let Some(window) = shared.app.get_webview_window(&label(kind)) {
            let _ = window.set_ignore_cursor_events(true);
            if let (Ok(position), Ok(size), Ok(scale)) = (window.outer_position(), window.inner_size(), window.scale_factor()) {
                let position = position.to_logical::<f64>(scale);
                let size = size.to_logical::<f64>(scale);
                places.insert(kind.to_string(), Place { x: position.x, y: position.y, width: size.width, height: size.height });
            }
        }
    }
    {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        inner.saved.places.extend(places);
    }
    shared.overlays.save();
}

/// Ends the move of one overlay: its place is kept, it lets the clicks through again, and the window that had the
/// focus before (the game) gets it back.
fn end_move(shared: &Shared) {
    let foreground = {
        let mut inner = shared.overlays.inner.lock().expect("overlay lock");
        inner.pointer.moving = None;
        inner.pointer.pressed_on = None;
        std::mem::take(&mut inner.pointer.foreground)
    };
    settle(shared);
    platform::give_focus_back(foreground);
    #[cfg(debug_assertions)]
    eprintln!("[desktop] overlay move ended, focus back to {foreground:#x}");
}

/// What one tick of the tracker changes.
#[derive(Debug, PartialEq)]
enum Step {
    /// The overlay under the cursor changed.
    Hover,
    /// A left click on this overlay: it takes the mouse, to be moved and resized.
    StartMove(&'static str),
    /// A left click on the close button of this opened overlay: hidden until the next game.
    Dismiss(&'static str),
    /// The cursor left the overlay being moved, or a right click asked for the game.
    EndMove,
}

/// The tracker's logic, apart from the windows: `over` is the overlay under the cursor (among those showing
/// something), `on_close` whether the cursor is on its close button (drawn on an opened card only).
fn step(pointer: &mut Pointer, over: Option<&'static str>, on_close: bool, buttons: Buttons) -> Vec<Step> {
    let pressed = buttons.left && !pointer.left_was_down;
    let released = !buttons.left && pointer.left_was_down;
    let right_pressed = buttons.right && !pointer.right_was_down;
    pointer.left_was_down = buttons.left;
    pointer.right_was_down = buttons.right;
    let mut steps = Vec::new();

    if let Some(moving) = pointer.moving {
        // While the left button is down the player drags or resizes it, and the cursor may leave the window a
        // moment. A right click is for the game: the overlay lets go at once, so the next one reaches it.
        let keep = !right_pressed && (buttons.left || over == Some(moving));
        if keep {
            return steps;
        }
        pointer.moving = None;
        pointer.pressed_on = None;
        steps.push(Step::EndMove);
    } else if pressed {
        // Only an overlay the cursor already opened (it rested on it, `HOVER_TICKS`) can be picked up: a click
        // through a compact card, meant for the game in a fight, must never turn it into a window that takes the
        // mouse and the focus.
        let on = over.filter(|kind| pointer.hovered == Some(*kind));
        // The close button of an opened card: its click closes it, it never moves it.
        pointer.pressed_close = on.is_some() && on_close;
        pointer.pressed_on = on.filter(|_| !pointer.pressed_close);
    } else if released {
        if std::mem::take(&mut pointer.pressed_close) {
            if let Some(kind) = over.filter(|kind| on_close && pointer.hovered == Some(*kind)) {
                pointer.hovered = None;
                pointer.last_over = None;
                pointer.over_ticks = 0;
                steps.push(Step::Dismiss(kind));
                return steps;
            }
        } else if let Some(kind) = pointer.pressed_on.take().filter(|kind| over == Some(*kind)) {
            pointer.moving = Some(kind);
            steps.push(Step::StartMove(kind));
        }
    }

    if over == pointer.last_over {
        pointer.over_ticks = pointer.over_ticks.saturating_add(1);
    } else {
        pointer.last_over = over;
        pointer.over_ticks = 1;
    }
    let hovered = pointer.moving.or(match over {
        Some(kind) if pointer.hovered == Some(kind) || pointer.over_ticks >= HOVER_TICKS => Some(kind),
        _ => None,
    });
    if pointer.hovered != hovered {
        pointer.hovered = hovered;
        steps.push(Step::Hover);
    }
    steps
}

/// A place on screen, in physical pixels (the cursor's unit).
#[derive(Clone, Copy, Debug, PartialEq)]
struct Rect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl Rect {
    fn contains(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.width && y >= self.y && y < self.y + self.height
    }

    /// The part of this window its page draws.
    fn part(&self, hit: &Hit, scale: f64) -> Rect {
        Rect { x: self.x + hit.x * scale, y: self.y + hit.y * scale, width: hit.width * scale, height: hit.height * scale }
    }

    /// The smallest rectangle holding both.
    fn union(&self, other: &Rect) -> Rect {
        let (x, y) = (self.x.min(other.x), self.y.min(other.y));
        let right = (self.x + self.width).max(other.x + other.width);
        let bottom = (self.y + self.height).max(other.y + other.height);
        Rect { x, y, width: right - x, height: bottom - y }
    }
}

/// What can be hovered at one tick. At rest, what the page draws compact; open, what it draws open together with
/// that (the card opens from the compact one: a card that opened smaller than it was would close under the
/// cursor, then open again) — the whole window until the page has said; being moved, the whole window.
fn hover_zone(window: Rect, scale: f64, zone: Zone, drawn: &Drawn) -> Option<Rect> {
    let rest = drawn.rest.map(|hit| window.part(&hit, scale));
    match zone {
        Zone::Moving => Some(window),
        Zone::Open => Some(match (drawn.open.map(|hit| window.part(&hit, scale)), rest) {
            (Some(open), Some(rest)) => open.union(&rest),
            (Some(open), None) => open,
            (None, _) => window,
        }),
        Zone::Rest => rest,
    }
}

#[derive(Default)]
struct Tracker {
    windows: Vec<(&'static str, Rect, f64)>,
    read_at: Option<Instant>,
}

/// Follows the mouse over the overlays for as long as the app runs. The overlays let every click through, so
/// they never see the mouse themselves: the cursor and the buttons are read here (reading only — nothing is ever
/// sent to the game), every 50 ms while an overlay shows something, and the hover and the moves reach the pages
/// through the state.
pub fn spawn_tracker(shared: Arc<Shared>) {
    let _ = std::thread::Builder::new().name("overlay-pointer".into()).spawn(move || {
        let mut tracker = Tracker::default();
        loop {
            let wait = track(&shared, &mut tracker);
            std::thread::sleep(wait);
        }
    });
}

fn track(shared: &Shared, tracker: &mut Tracker) -> Duration {
    // Never held while a window is asked something: a window call waits for the main thread.
    let (arranging, targets, moving) = {
        let inner = shared.overlays.inner.lock().expect("overlay lock");
        let pointer = inner.pointer;
        let targets: Vec<(&'static str, Zone, Drawn)> = OVERLAY_KINDS
            .iter()
            .copied()
            .filter(|kind| !inner.saved.hidden.iter().any(|hidden| hidden == kind) && !inner.dismissed.contains(kind))
            .map(|kind| {
                let zone = if pointer.moving == Some(kind) {
                    Zone::Moving
                } else if pointer.hovered == Some(kind) {
                    Zone::Open
                } else {
                    Zone::Rest
                };
                (kind, zone, inner.drawn.get(kind).copied().unwrap_or_default())
            })
            .filter(|(_, zone, drawn)| *zone != Zone::Rest || drawn.rest.is_some())
            .collect();
        (inner.arranging, targets, pointer.moving.is_some())
    };
    // A placement takes the mouse itself; with nothing on screen there is nothing to hover.
    if arranging || targets.is_empty() {
        tracker.read_at = None;
        return IDLE_EVERY;
    }

    if moving || tracker.read_at.is_none_or(|at| at.elapsed() >= RECTS_EVERY) {
        tracker.windows = OVERLAY_KINDS
            .iter()
            .filter_map(|kind| {
                let window = shared.app.get_webview_window(&label(kind))?;
                let position = window.inner_position().ok()?;
                let size = window.inner_size().ok()?;
                let scale = window.scale_factor().ok()?;
                let rect = Rect { x: position.x as f64, y: position.y as f64, width: size.width as f64, height: size.height as f64 };
                Some((*kind, rect, scale))
            })
            .collect();
        tracker.read_at = Some(Instant::now());
    }
    let Some((x, y)) = platform::cursor().or_else(|| shared.app.cursor_position().ok().map(|at| (at.x, at.y))) else {
        return TRACK_EVERY;
    };
    let window_of = |kind: &str| tracker.windows.iter().find(|(window, _, _)| *window == kind).map(|(_, rect, scale)| (*rect, *scale));
    let under = targets.iter().find(|(kind, zone, drawn)| {
        window_of(kind)
            .and_then(|(rect, scale)| hover_zone(rect, scale, *zone, drawn))
            .is_some_and(|area| area.contains(x, y))
    });
    let over = under.map(|(kind, _, _)| *kind);
    let on_close = under.is_some_and(|(kind, zone, drawn)| {
        *zone == Zone::Open
            && drawn.close.zip(window_of(kind)).is_some_and(|(close, (rect, scale))| rect.part(&close, scale).contains(x, y))
    });
    let buttons = platform::buttons();

    let steps = step(&mut shared.overlays.inner.lock().expect("overlay lock").pointer, over, on_close, buttons);
    for step in &steps {
        match step {
            Step::StartMove(kind) => {
                // The game still has the focus: the click went through to it.
                shared.overlays.inner.lock().expect("overlay lock").pointer.foreground = platform::foreground();
                if let Some(window) = shared.app.get_webview_window(&label(kind)) {
                    let _ = window.set_ignore_cursor_events(false);
                    // The lock was not held during the window call: a placement started and ended meanwhile reset
                    // the move, and nothing would ever give this window's clicks back to the game. Checked after
                    // the call, so a change after the check makes its own window calls (`settle`) after ours.
                    let still = {
                        let inner = shared.overlays.inner.lock().expect("overlay lock");
                        inner.arranging || inner.pointer.moving == Some(*kind)
                    };
                    if !still {
                        let _ = window.set_ignore_cursor_events(true);
                    }
                }
            }
            Step::EndMove => {
                end_move(shared);
                tracker.read_at = None;
            }
            Step::Dismiss(kind) => {
                let _ = dismiss(shared, kind, true);
            }
            Step::Hover => {}
        }
    }
    if !steps.is_empty() {
        #[cfg(debug_assertions)]
        eprintln!("[desktop] overlay pointer {steps:?} at ({x}, {y}), over {over:?}");
        emit(shared);
    }
    TRACK_EVERY
}

/// The mouse and the focus, read and given back natively: no input is ever sent to the game.
#[cfg(windows)]
mod platform {
    use super::Buttons;

    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetAsyncKeyState(key: i32) -> i16;
        fn GetCursorPos(point: *mut Point) -> i32;
        fn GetSystemMetrics(index: i32) -> i32;
        fn GetForegroundWindow() -> isize;
        fn SetForegroundWindow(window: isize) -> i32;
    }

    const VK_LBUTTON: i32 = 0x01;
    const VK_RBUTTON: i32 = 0x02;
    const SM_SWAPBUTTON: i32 = 23;

    fn down(key: i32) -> bool {
        // SAFETY: plain value in, plain value out; the call only reads the button's state.
        let state = unsafe { GetAsyncKeyState(key) };
        (state as u16 & 0x8000) != 0
    }

    /// The buttons as the player knows them: GetAsyncKeyState reads the physical ones, which a left-handed setup
    /// swaps.
    pub fn buttons() -> Buttons {
        // SAFETY: plain value in, plain value out.
        let swapped = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
        let (left, right) = (down(VK_LBUTTON), down(VK_RBUTTON));
        if swapped {
            Buttons { left: right, right: left }
        } else {
            Buttons { left, right }
        }
    }

    /// The cursor, in physical pixels (the app is per-monitor DPI aware, like the windows' positions).
    pub fn cursor() -> Option<(f64, f64)> {
        let mut point = Point { x: 0, y: 0 };
        // SAFETY: the pointer is to a live local of the layout the call expects.
        let ok = unsafe { GetCursorPos(&mut point) } != 0;
        ok.then_some((point.x as f64, point.y as f64))
    }

    /// The window that has the focus now.
    pub fn foreground() -> isize {
        // SAFETY: no argument; returns a window handle, or 0.
        unsafe { GetForegroundWindow() }
    }

    /// Gives the focus back to a window (the game) once an overlay was moved. Allowed: the app has the focus then,
    /// since the player just clicked its overlay.
    pub fn give_focus_back(window: isize) {
        if window != 0 {
            // SAFETY: a handle read from GetForegroundWindow; a stale one is refused by the call.
            unsafe {
                SetForegroundWindow(window);
            }
        }
    }
}

/// On macOS the buttons are read from Core Graphics and the cursor from the app; the focus is not given back (an
/// overlay moved there keeps it until the game is clicked).
#[cfg(target_os = "macos")]
mod platform {
    use super::Buttons;

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
    }

    /// `kCGEventSourceStateCombinedSessionState`, `kCGMouseButtonLeft`, `kCGMouseButtonRight`.
    const COMBINED_SESSION_STATE: i32 = 0;
    const LEFT_BUTTON: u32 = 0;
    const RIGHT_BUTTON: u32 = 1;

    pub fn buttons() -> Buttons {
        // SAFETY: plain values in, a boolean out.
        unsafe {
            Buttons {
                left: CGEventSourceButtonState(COMBINED_SESSION_STATE, LEFT_BUTTON),
                right: CGEventSourceButtonState(COMBINED_SESSION_STATE, RIGHT_BUTTON),
            }
        }
    }

    pub fn cursor() -> Option<(f64, f64)> {
        None
    }

    pub fn foreground() -> isize {
        0
    }

    pub fn give_focus_back(_window: isize) {}
}

#[cfg(not(any(windows, target_os = "macos")))]
mod platform {
    use super::Buttons;

    pub fn buttons() -> Buttons {
        Buttons::default()
    }

    pub fn cursor() -> Option<(f64, f64)> {
        None
    }

    pub fn foreground() -> isize {
        0
    }

    pub fn give_focus_back(_window: isize) {}
}

/// Where an overlay starts, on the main screen, around League's HUD: the build on the right above the
/// minimap, a drop at the top, an item warning above the spell bar.
fn default_place(app: &AppHandle, kind: &str) -> Place {
    let (left, top, width, height) = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|monitor| {
            let scale = monitor.scale_factor();
            let position = monitor.position().to_logical::<f64>(scale);
            let size = monitor.size().to_logical::<f64>(scale);
            (position.x, position.y, size.width, size.height)
        })
        .unwrap_or((0.0, 0.0, 1920.0, 1080.0));
    let (w, h) = match kind {
        "build" => (300.0, 190.0),
        "drop" => (340.0, 120.0),
        _ => (420.0, 110.0),
    };
    let (x, y) = match kind {
        "build" => (width - w - 24.0, height * 0.28),
        "drop" => ((width - w) / 2.0, 96.0),
        _ => ((width - w) / 2.0, height - h - 250.0),
    };
    Place { x: left + x.max(0.0), y: top + y.max(0.0), width: w, height: h }
}

/// A place saved on a screen since unplugged would put the overlay out of sight: its middle must be on one.
fn on_screen(app: &AppHandle, place: &Place) -> bool {
    let (x, y) = (place.x + place.width / 2.0, place.y + place.height / 2.0);
    app.available_monitors()
        .map(|monitors| {
            monitors.iter().any(|monitor| {
                let scale = monitor.scale_factor();
                let position = monitor.position().to_logical::<f64>(scale);
                let size = monitor.size().to_logical::<f64>(scale);
                x >= position.x && x < position.x + size.width && y >= position.y && y < position.y + size.height
            })
        })
        .unwrap_or(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const UP: Buttons = Buttons { left: false, right: false };
    const LEFT: Buttons = Buttons { left: true, right: false };
    const RIGHT: Buttons = Buttons { left: false, right: true };

    #[test]
    fn a_saved_file_reads_back_and_tolerates_missing_fields() {
        let saved: Saved = serde_json::from_str(r#"{"places":{"build":{"x":10,"y":20,"width":300,"height":190}}}"#).unwrap();
        assert_eq!(saved.places["build"], Place { x: 10.0, y: 20.0, width: 300.0, height: 190.0 });
        assert!(saved.hidden.is_empty());
        assert_eq!(idle_opacity(&saved), DEFAULT_IDLE_OPACITY);
        let empty: Saved = serde_json::from_str("{}").unwrap();
        assert!(empty.places.is_empty());
    }

    #[test]
    fn the_idle_opacity_stays_visible() {
        let saved = |opacity| Saved { idle_opacity: Some(opacity), ..Saved::default() };
        assert_eq!(idle_opacity(&saved(0.5)), 0.5);
        assert_eq!(idle_opacity(&saved(0.0)), MIN_IDLE_OPACITY);
        assert_eq!(idle_opacity(&saved(3.0)), 1.0);
        assert_eq!(idle_opacity(&saved(f64::NAN)), DEFAULT_IDLE_OPACITY);
    }

    #[test]
    fn a_game_starts_when_its_id_changes() {
        let first = json!({ "gameId": "EUW1_1", "live": {} });
        let again = json!({ "gameId": "EUW1_1", "live": { "drops": [] } });
        let next = json!({ "gameId": "EUW1_2", "live": {} });
        assert_eq!(game_id(None), None);
        assert_eq!(game_id(Some(&first)), game_id(Some(&again)));
        assert_ne!(game_id(Some(&first)), game_id(Some(&next)));
    }

    #[test]
    fn only_an_overlay_window_reports_what_it_draws() {
        assert_eq!(kind_of("overlay-build"), Some("build"));
        assert_eq!(kind_of("overlay-item"), Some("item"));
        assert_eq!(kind_of("overlay-other"), None);
        assert_eq!(kind_of("main"), None);
        assert!(Hit { x: 0.0, y: 0.0, width: 120.0, height: 40.0 }.valid());
        assert!(!Hit { x: 0.0, y: 0.0, width: 0.0, height: 40.0 }.valid());
        assert!(!Hit { x: f64::NAN, y: 0.0, width: 10.0, height: 40.0 }.valid());
    }

    #[test]
    fn only_what_the_page_draws_can_be_hovered() {
        let window = Rect { x: 1000.0, y: 500.0, width: 600.0, height: 380.0 };
        let rest = Hit { x: 6.0, y: 6.0, width: 150.0, height: 30.0 };
        let drawn = Drawn { rest: Some(rest), ..Drawn::default() };
        // At 200 % the page's logical pixels are twice as many physical ones.
        let at_rest = hover_zone(window, 2.0, Zone::Rest, &drawn).unwrap();
        assert_eq!(at_rest, Rect { x: 1012.0, y: 512.0, width: 300.0, height: 60.0 });
        assert!(at_rest.contains(1100.0, 540.0) && !at_rest.contains(1400.0, 800.0));
        assert_eq!(hover_zone(window, 2.0, Zone::Rest, &Drawn::default()), None);
        // Opened before the page said how big: the whole window; moved: always the whole window.
        assert_eq!(hover_zone(window, 2.0, Zone::Open, &drawn), Some(window));
        assert_eq!(hover_zone(window, 2.0, Zone::Moving, &drawn), Some(window));
    }

    #[test]
    fn an_open_card_stays_open_over_itself_and_where_it_opened_from_only() {
        let window = Rect { x: 0.0, y: 0.0, width: 300.0, height: 190.0 };
        // Compact on one line, wider than the card it opens into, which leaves the bottom of the window empty.
        let drawn = Drawn {
            rest: Some(Hit { x: 6.0, y: 6.0, width: 200.0, height: 34.0 }),
            open: Some(Hit { x: 6.0, y: 6.0, width: 150.0, height: 120.0 }),
            close: None,
        };
        let open = hover_zone(window, 1.0, Zone::Open, &drawn).unwrap();
        assert_eq!(open, Rect { x: 6.0, y: 6.0, width: 200.0, height: 120.0 });
        assert!(open.contains(190.0, 20.0), "still over the compact card: no flicker");
        assert!(!open.contains(100.0, 170.0), "the empty bottom of the window closes it");
    }

    /// The cursor resting on an overlay until it opens.
    fn rest(pointer: &mut Pointer, over: &'static str) {
        for _ in 0..HOVER_TICKS {
            step(pointer, Some(over), false, UP);
        }
        assert_eq!(pointer.hovered, Some(over));
    }

    #[test]
    fn hovering_opens_an_overlay_and_leaving_closes_it() {
        let mut pointer = Pointer::default();
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert_eq!(step(&mut pointer, Some("build"), false, UP), vec![Step::Hover]);
        assert_eq!(pointer.hovered, Some("build"));
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert_eq!(step(&mut pointer, None, false, UP), vec![Step::Hover]);
        assert_eq!(pointer.hovered, None);
    }

    #[test]
    fn a_mouse_swept_across_an_overlay_does_not_open_it() {
        let mut pointer = Pointer::default();
        assert!(step(&mut pointer, Some("drop"), false, UP).is_empty());
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert!(step(&mut pointer, None, false, UP).is_empty());
        assert_eq!(pointer.hovered, None);
    }

    #[test]
    fn a_left_click_on_an_overlay_makes_it_movable_until_the_cursor_leaves() {
        let mut pointer = Pointer::default();
        rest(&mut pointer, "item");
        assert!(step(&mut pointer, Some("item"), false, LEFT).is_empty());
        assert_eq!(step(&mut pointer, Some("item"), false, UP), vec![Step::StartMove("item")]);
        assert_eq!(pointer.moving, Some("item"));
        // Dragged, then resized past its edge with the button down: still moving.
        assert!(step(&mut pointer, Some("item"), false, LEFT).is_empty());
        assert!(step(&mut pointer, None, false, LEFT).is_empty());
        assert_eq!(pointer.hovered, Some("item"));
        // Released off it: the move ends and nothing is hovered any more.
        assert_eq!(step(&mut pointer, None, false, UP), vec![Step::EndMove, Step::Hover]);
        assert_eq!((pointer.moving, pointer.hovered), (None, None));
    }

    #[test]
    fn a_right_click_never_moves_an_overlay_and_ends_a_move() {
        let mut pointer = Pointer::default();
        rest(&mut pointer, "build");
        step(&mut pointer, Some("build"), false, RIGHT);
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert_eq!(pointer.moving, None);
        step(&mut pointer, Some("build"), false, LEFT);
        assert_eq!(step(&mut pointer, Some("build"), false, UP), vec![Step::StartMove("build")]);
        // Still over it, but the player right-clicks: the game needs that click, the overlay lets go.
        assert_eq!(step(&mut pointer, Some("build"), false, RIGHT), vec![Step::EndMove]);
        assert_eq!((pointer.moving, pointer.hovered), (None, Some("build")));
    }

    #[test]
    fn a_click_through_an_overlay_not_opened_yet_is_for_the_game() {
        let mut pointer = Pointer::default();
        // The cursor lands on the compact card and clicks at once, as in a fight: the click went to League.
        assert!(step(&mut pointer, Some("item"), false, LEFT).is_empty());
        assert!(step(&mut pointer, Some("item"), false, UP).is_empty());
        assert_eq!(pointer.moving, None);
        // It opened while the button was held: the press came before, so nothing moves either.
        let mut pointer = Pointer::default();
        step(&mut pointer, Some("build"), false, LEFT);
        step(&mut pointer, Some("build"), false, LEFT);
        step(&mut pointer, Some("build"), false, LEFT);
        assert_eq!(pointer.hovered, Some("build"));
        assert_eq!(step(&mut pointer, Some("build"), false, UP), vec![]);
        assert_eq!(pointer.moving, None);
    }

    #[test]
    fn a_click_that_starts_or_ends_elsewhere_moves_nothing() {
        let mut pointer = Pointer::default();
        rest(&mut pointer, "build");
        step(&mut pointer, Some("build"), false, LEFT);
        assert_eq!(step(&mut pointer, None, false, UP), vec![Step::Hover]);
        assert_eq!(pointer.moving, None);
        step(&mut pointer, None, false, LEFT);
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert_eq!(pointer.moving, None);
    }

    #[test]
    fn a_click_on_the_close_button_of_an_opened_card_closes_it() {
        let mut pointer = Pointer::default();
        rest(&mut pointer, "drop");
        assert!(step(&mut pointer, Some("drop"), true, LEFT).is_empty());
        assert_eq!(step(&mut pointer, Some("drop"), true, UP), vec![Step::Dismiss("drop")]);
        assert_eq!((pointer.moving, pointer.hovered), (None, None));
    }

    #[test]
    fn a_click_that_leaves_the_close_button_does_nothing() {
        let mut pointer = Pointer::default();
        rest(&mut pointer, "build");
        step(&mut pointer, Some("build"), true, LEFT);
        // Released on the card but off the button: neither closed nor picked up.
        assert!(step(&mut pointer, Some("build"), false, UP).is_empty());
        assert_eq!((pointer.moving, pointer.hovered), (None, Some("build")));
        // Pressed on the card, released on the button: a move, as before.
        step(&mut pointer, Some("build"), false, LEFT);
        assert_eq!(step(&mut pointer, Some("build"), true, UP), vec![Step::StartMove("build")]);
    }

    #[test]
    fn the_close_button_of_a_card_not_opened_is_not_there() {
        let mut pointer = Pointer::default();
        step(&mut pointer, Some("item"), true, LEFT);
        assert!(step(&mut pointer, Some("item"), true, UP).is_empty());
        assert_eq!(pointer.moving, None);
    }

    #[test]
    fn a_closed_overlay_shows_again_at_the_next_game() {
        let overlays = Overlays::load(None);
        let first = json!({ "gameId": "EUW1_1", "live": {} });
        let next = json!({ "gameId": "EUW1_2", "live": {} });
        {
            let mut inner = overlays.inner.lock().unwrap();
            inner.dismissed.insert("build");
            inner.dismissed_in = Some("EUW1_1".into());
            forget_dismissed(&mut inner, Some(&first));
        }
        assert_eq!(overlays.state().dismissed, vec!["build".to_string()]);
        forget_dismissed(&mut overlays.inner.lock().unwrap(), Some(&next));
        assert!(overlays.state().dismissed.is_empty());
    }

    #[test]
    fn a_turned_off_overlay_leaves_the_enabled_list() {
        let overlays = Overlays::load(None);
        overlays.inner.lock().unwrap().saved.hidden.push("drop".into());
        let state = overlays.state();
        assert_eq!(state.enabled, vec!["build".to_string(), "item".to_string()]);
        assert!(!state.arranging);
        assert!(state.payload.is_none());
        assert_eq!((state.hovered, state.moving), (None, None));
        assert_eq!(state.idle_opacity, DEFAULT_IDLE_OPACITY);
        assert!(state.dismissed.is_empty());
    }

    #[test]
    fn settings_are_saved_whole_and_read_back() {
        let dir = std::env::temp_dir().join(format!("jd-overlays-{}", std::process::id()));
        let path = dir.join("overlays.json");
        let overlays = Overlays::load(Some(path.clone()));
        {
            let mut inner = overlays.inner.lock().unwrap();
            inner.saved.hidden.push("drop".into());
            inner.saved.idle_opacity = Some(0.5);
            inner.saved.places.insert("build".into(), Place { x: 10.0, y: 20.0, width: 300.0, height: 120.0 });
        }
        overlays.save();
        assert!(!path.with_extension("json.tmp").exists());
        let back = Overlays::load(Some(path)).state();
        assert_eq!(back.enabled, vec!["build".to_string(), "item".to_string()]);
        assert_eq!(back.idle_opacity, 0.5);
        let _ = std::fs::remove_dir_all(dir);
    }
}
