//! The Tonnetz demo's music theory: `live/tonnetz.xtl` run by X_eTaL's own
//! interpreter (`xetal-play`), a line in and its answer out. The same code
//! runs natively (`src/main.rs`) and in the page (WebAssembly, `wasm` below).

use std::collections::BTreeMap;
use std::io::Write;
use std::sync::{Arc, Mutex, PoisonError};

use xetal_play::{Interactive, Step};
use xetal_store::Store;

/// The program, as the store's `main.xtl` (the name a page's program is
/// loaded under).
pub const FILES: &[(&str, &str)] = &[("main.xtl", include_str!("../tonnetz.xtl"))];

/// The most transitions one answer may take before it counts as stuck.
const BUDGET: usize = 50_000_000;

/// The files, read-only; a path is found by its last component.
struct Files(BTreeMap<String, String>);

impl Store for Files {
    fn get(&self, path: &str) -> Result<String, String> {
        let name = path.rsplit('/').next().unwrap_or(path);
        self.0
            .get(path)
            .or_else(|| self.0.get(name))
            .cloned()
            .ok_or_else(|| format!("{path}: no such file"))
    }

    fn put(&self, path: &str, _text: &str) -> Result<(), String> {
        Err(format!("{path}: this host writes no files"))
    }
}

/// What the program prints, kept until taken.
#[derive(Clone, Default)]
struct Out(Arc<Mutex<Vec<u8>>>);

impl Out {
    fn take(&self) -> String {
        let mut b = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        String::from_utf8_lossy(&std::mem::take(&mut *b)).into_owned()
    }
}

impl Write for Out {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        let mut b = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        b.extend_from_slice(buf);
        Ok(buf.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

/// The running program.
pub struct Live {
    run: Interactive,
    out: Out,
}

impl Live {
    /// Loads and checks the program and runs it to its first read; gives
    /// it and what it printed (`ready`), or the error.
    pub fn start() -> Result<(Live, String), String> {
        let files = FILES
            .iter()
            .map(|(n, t)| ((*n).to_string(), (*t).to_string()));
        xetal_store::install(Arc::new(Files(files.collect())));
        xetal_macro::libraries_in_store(true);
        let out = Out::default();
        let run = Interactive::start(FILES[0].1, 1, Box::new(out.clone()))
            .map_err(|r| format!("the program did not start: {}{}", r.out, r.err))?;
        let mut live = Live { run, out };
        let printed = live.settle()?;
        Ok((live, printed))
    }

    /// Gives the program a line (`triad 0`, `torus 8 3 1`) and runs it to
    /// its next read: what it printed.
    pub fn ask(&mut self, line: &str) -> Result<String, String> {
        self.run.feed(line.to_string());
        self.settle()
    }

    /// Runs the program until it waits for its next line.
    fn settle(&mut self) -> Result<String, String> {
        match self.run.step(BUDGET) {
            Step::Running => Err("an answer took too long".into()),
            Step::Waiting => Ok(self.out.take()),
            Step::Done(r) if r.err.is_empty() => Ok(self.out.take()),
            Step::Done(r) => Err(format!("the program failed: {}{}", self.out.take(), r.err)),
            _ => Err("the program waits for a key or an event, not a line".into()),
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;

    use wasm_bindgen::prelude::wasm_bindgen;

    use crate::Live;

    thread_local! {
        static LIVE: RefCell<Option<Live>> = const { RefCell::new(None) };
    }

    /// Starts the program: what it printed (`ready`), or `error: ...`.
    #[wasm_bindgen]
    pub fn start() -> String {
        match Live::start() {
            Ok((live, printed)) => {
                LIVE.with(|l| *l.borrow_mut() = Some(live));
                printed
            }
            Err(e) => format!("error: {e}"),
        }
    }

    /// One line in, the program's answer out (or `error: ...`).
    #[wasm_bindgen]
    pub fn ask(line: &str) -> String {
        LIVE.with(|l| match l.borrow_mut().as_mut() {
            Some(live) => live.ask(line).unwrap_or_else(|e| format!("error: {e}")),
            None => "error: not started".into(),
        })
    }
}
