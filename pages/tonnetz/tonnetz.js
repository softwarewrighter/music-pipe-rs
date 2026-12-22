// The Tonnetz page: draws what live/tonnetz.xtl (X_eTaL, as WebAssembly)
// answers and plays the pre-rendered chords. No music theory lives here.
import * as THREE from "three";
// The program and its loader are fetched with the page's version, so a
// cached copy of one is never run with a newer other (see index.html ?ts=).
const VERSION = new URL(import.meta.url).searchParams.get("ts") || "0";
const { default: init, start, ask } = await import(`./live/tonnetz_live.js?ts=${VERSION}`);

const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const WORDS = ["P", "L", "R"];
const $ = (id) => document.getElementById(id);
const state = { ready: false, current: null, pitches: [], cell: null, t: null, history: [], thist: [], playing: false, error: null };
window.tonnetz = state;                       // for headless checks (state.check below)

// ---------------------------------------------------------------- X_eTaL
/** One command to the program: its answer as { key: [numbers] }. */
function query(line) {
  const out = ask(line);
  if (out.startsWith("error")) throw new Error(out);
  const res = {};
  for (const l of out.split("\n")) {
    const [k, ...v] = l.trim().split(/\s+/);
    if (k && k !== "ok") res[k] = v.map(Number);
  }
  return res;
}
const triadCache = new Map();
function triad(id) {
  if (!triadCache.has(id)) {
    const t = query(`triad ${id}`).triad;
    triadCache.set(id, { id, root: t[1], minor: t[2] === 1, notes: t.slice(3, 6), P: t[6], L: t[7], R: t[8] });
  }
  return triadCache.get(id);
}
const chordName = (id) => NAMES[id >> 1] + (id & 1 ? "m" : "");
function wordOf(k) {
  if (k < 0) return "3+ steps";
  if (k === 0) return "same";
  if (k <= 3) return WORDS[k - 1];
  if (k <= 12) { const i = k - 4; return WORDS[Math.floor(i / 3)] + WORDS[i % 3]; }
  const i = k - 13;
  return WORDS[Math.floor(i / 9)] + WORDS[Math.floor(i / 3) % 3] + WORDS[i % 3];
}

// ---------------------------------------------------------------- audio
// 88 recorded piano notes, MIDI 21 (A0) to 108 (C8): a chord is its notes
// started together, at the pitches the keyboard or the voice leading chose.
// Each note is evened out to the same peak as it loads, and everything goes
// through a limiter, so a chord is loud but never clips.
const noteName = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
let ctx = null, out = null, buffers = new Map(), norm = new Map(), voices = [], loading = null;
function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    out = ctx.createGain(); out.gain.value = 1.0;
    out.connect(lim).connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  if (!loading) {
    loading = Promise.allSettled([...Array(88).keys()].map(async (k) => {
      const m = 21 + k, data = await (await fetch(`notes/${m}.mp3?ts=${VERSION}`)).arrayBuffer();
      const buf = await ctx.decodeAudioData(data);
      let peak = 1e-4;
      for (let c = 0; c < buf.numberOfChannels; c++) for (const x of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(x));
      buffers.set(m, buf); norm.set(m, 0.7 / peak);
    })).then((r) => {                           // a note that failed is skipped, not the whole sound
      const bad = r.filter((x) => x.status === "rejected").length;
      if (bad) { console.error(`${bad} piano notes failed to load`, r.find((x) => x.reason)?.reason); sayAudio(`${bad} notes failed to load: reload the page`); }
    });
  }
  return loading;
}
function sayAudio(text) { const el = $("audio"); if (el) el.textContent = text; }
// Browsers keep a page silent until a click unlocks it: unlock on the first one,
// anywhere on the page, and say so when it is still locked.
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { audio(); }, { capture: true });
async function sound(pitches) {
  await audio();
  if (ctx.state !== "running") { sayAudio("Sound is off: click the page to turn it on."); try { await ctx.resume(); } catch {} }
  sayAudio(ctx.state === "running" ? "" : "Sound is off: click the page to turn it on.");
  const now = ctx.currentTime;
  for (const v of voices) { v.g.gain.setTargetAtTime(0, now, 0.07); v.s.stop(now + 0.5); }
  voices = pitches.filter((m) => buffers.has(m)).map((m) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffers.get(m);
    s.connect(g).connect(out);
    g.gain.value = norm.get(m) * 0.55;
    s.start(now);
    return { s, g };
  });
}

/** Notes at an exact time, for the composer: each sounds for dur seconds and
 *  fades; stopAll() silences them. Returns false while the notes load. */
const scheduled = new Set();
function schedule(pitches, when, dur, level = 0.55) {
  if (!ctx || buffers.size === 0) return false;
  for (const m of pitches) {
    if (!buffers.has(m)) continue;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffers.get(m);
    s.connect(g).connect(out);
    g.gain.setValueAtTime(norm.get(m) * level, when);
    g.gain.setTargetAtTime(0, when + Math.max(0.05, dur - 0.05), 0.08);
    s.start(when); s.stop(when + dur + 0.6);
    const v = { s, g }; scheduled.add(v); s.onended = () => scheduled.delete(v);
  }
  return true;
}
function stopAll() {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const v of [...scheduled, ...voices]) { try { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, 0.03); v.s.stop(now + 0.2); } catch {} }
  scheduled.clear(); voices = [];
}

// ---------------------------------------------------------------- playing
/** Play triad id. From the keyboard: that triangle's pitches and its torus
 *  triangle t; otherwise X_eTaL finds the torus triangle of id nearest the
 *  last chord (one note moved for P, L, R) and puts the root in the bass. */
function play(id, pitches = null, t = null) {
  const prev = state.current;
  if (!pitches) {
    const last = state.pitches.length === 3 ? state.pitches : [62, 66, 69];   // start above middle C: the chord copies are 2 octaves apart, C3 is too low for laptop speakers
    const nr = query(`near ${id} ${last.join(" ")}`).near;
    t = nr[0]; pitches = nr.slice(1);
  }
  const upper = pitches.length === 4 ? pitches.slice(1) : pitches;
  state.current = id;
  state.pitches = [...upper].sort((a, b) => a - b);
  state.sounding = pitches;
  state.t = t;
  state.history.push(id); state.thist.push(t);
  if (state.history.length > 64) { state.history.shift(); state.thist.shift(); }
  const tr = triad(id);
  $("now").textContent = chordName(id);
  $("notes").textContent = pitches.map(noteName).join(" · ") + (tr.minor ? "   minor Δ" : "   major ∇");
  let step = "";
  if (prev !== null) step = ` <i>${wordOf(query(`rel ${prev} ${id}`).rel[0])}</i> `;
  trail.push((trail.length ? step : "") + `<b>${chordName(id)}</b>`);
  if (trail.length > 40) trail.shift();
  $("trail").innerHTML = trail.join(" →");
  sound(pitches);
  piano.press(pitches);
  flat.draw();
  torus.paint();
}
const trail = [];
function transform(t) { if (state.current !== null) play(triad(state.current)[WORDS[t - 1]]); }

// ---------------------------------------------------------------- flat keyboard
const flat = (() => {
  const cv = $("flat"), g = cv.getContext("2d");
  const S = 62, H3 = (S * Math.sqrt(3)) / 2;
  let ox = -(5.5 + 0.75) * S, oy = 1.5 * H3, w = 0, h = 0, grid = null, gridKey = "";
  function size() {
    const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
    w = r.width; h = r.height; cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
  }
  // lattice (i, j) -> screen; j goes up
  const X = (i, j) => w / 2 + ox + (i + j / 2) * S;
  const Y = (i, j) => h / 2 + oy - j * H3;
  function range() {
    const j0 = Math.floor((oy - h / 2) / H3) - 1, j1 = Math.ceil((oy + h / 2) / H3) + 1;
    const i0 = Math.floor((-w / 2 - ox) / S - j1 / 2) - 1, i1 = Math.ceil((w / 2 - ox) / S - j0 / 2) + 1;
    return { i0, j0, c: i1 - i0 + 1, r: j1 - j0 + 1 };
  }
  function fetchGrid() {
    const { i0, j0, c, r } = range(), key = `${i0} ${j0} ${c} ${r}`;
    if (key !== gridKey) { grid = { i0, j0, c, r, ...query(`grid ${key}`) }; gridKey = key; }
    return grid;
  }
  const at = (G, arr, i, j) => arr[(j - G.j0) * G.c + (i - G.i0)];
  function tri(pts, fill, stroke) {
    g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.lineTo(...pts[2]); g.closePath();
    g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1; g.stroke();
  }
  /** A triangle's torus triangle and its three pitches, low to high (as the
   *  torus voices it, so a triangle across a fold sounds close too). */
  const triT = (G, i, j, up) => at(G, up ? G.tu : G.td, i, j);
  function triPitches(G, i, j, up) {
    const t = triT(G, i, j, up), c = torusCells();
    return [c.p1[t], c.p2[t], c.p3[t]].sort((p, q) => p - q);
  }
  function shade(id, G, i, j, up) {
    const cur = state.current, k = state.history.lastIndexOf(id), age = k < 0 ? 99 : state.history.length - 1 - k;
    if (id === cur) return triT(G, i, j, up) === state.t ? "#ffe066" : "rgba(255,224,102,0.22)";
    const base = id & 1 ? [106, 169, 233] : [242, 166, 90];
    const a = age < 6 ? 0.62 - age * 0.08 : 0.16;
    return `rgba(${base[0]},${base[1]},${base[2]},${a})`;
  }
  function draw() {
    if (!state.ready) return;
    const G = fetchGrid();
    g.clearRect(0, 0, w, h);
    for (let j = G.j0; j < G.j0 + G.r - 1; j++) for (let i = G.i0; i < G.i0 + G.c - 1; i++) {
      tri([[X(i, j), Y(i, j)], [X(i + 1, j), Y(i + 1, j)], [X(i, j + 1), Y(i, j + 1)]], shade(at(G, G.up, i, j), G, i, j, true), "#2b3142");
      tri([[X(i + 1, j), Y(i + 1, j)], [X(i, j + 1), Y(i, j + 1)], [X(i + 1, j + 1), Y(i + 1, j + 1)]], shade(at(G, G.down, i, j), G, i, j, false), "#2b3142");
    }
    if (state.shape || state.ghost) drawShapes(G); else state.shapeLit = [];
    const notes = state.current === null ? [] : triad(state.current).notes, lit = new Set(state.shapeLit || []);
    // the corners of every copy of the torus triangle that is sounding
    for (let j = G.j0; j < G.j0 + G.r - 1; j++) for (let i = G.i0; i < G.i0 + G.c - 1; i++) {
      if (triT(G, i, j, true) === state.t) [[i, j], [i + 1, j], [i, j + 1]].forEach(([a, b]) => lit.add(`${a},${b}`));
      if (triT(G, i, j, false) === state.t) [[i + 1, j], [i, j + 1], [i + 1, j + 1]].forEach(([a, b]) => lit.add(`${a},${b}`));
    }
    g.textAlign = "center"; g.textBaseline = "middle";
    for (let j = G.j0; j < G.j0 + G.r; j++) for (let i = G.i0; i < G.i0 + G.c; i++) {
      const x = X(i, j), y = Y(i, j);
      if (x < -S || x > w + S || y < -S || y > h + S) continue;
      const pc = at(G, G.pc, i, j), m = at(G, G.pitch, i, j);
      const on = lit.has(`${i},${j}`), near = !on && notes.includes(pc);
      g.beginPath(); g.arc(x, y, 16, 0, 2 * Math.PI);
      g.fillStyle = on ? "#ffe066" : "#1d2130"; g.fill();
      g.strokeStyle = on ? "#fff3b0" : near ? "#c9b25a" : "#4a5370"; g.lineWidth = near ? 2.5 : 1.5; g.stroke();
      g.fillStyle = on ? "#1a1a1a" : "#e7e9ee";
      g.font = "600 13px system-ui, sans-serif"; g.fillText(NAMES[pc], x - 2, y);
      g.font = "500 9px system-ui, sans-serif"; g.fillText(String(Math.floor(m / 12) - 1), x + 9, y + 6);
    }
  }
  // The composer's chord shape (state.shape: its lattice vertices) is drawn at
  // its own place and at every copy of it, 12 columns or 4 rows away; a ghost
  // (state.ghost) where the pointer would put the next one.
  function drawShapes(G) {
    const lit = [];
    const outline = (verts, fill, stroke, dash) => {
      const key = new Set(verts.map(([a, b]) => `${a},${b}`)), has = (a, b) => key.has(`${a},${b}`);
      g.save(); g.setLineDash(dash); g.lineCap = "round";
      for (const [a, b] of verts) {                         // its triangles, filled
        if (has(a + 1, b) && has(a, b + 1)) tri([[X(a, b), Y(a, b)], [X(a + 1, b), Y(a + 1, b)], [X(a, b + 1), Y(a, b + 1)]], fill, "transparent");
        if (has(a + 1, b) && has(a + 1, b - 1)) tri([[X(a, b), Y(a, b)], [X(a + 1, b), Y(a + 1, b)], [X(a + 1, b - 1), Y(a + 1, b - 1)]], fill, "transparent");
      }
      g.strokeStyle = stroke; g.lineWidth = dash.length ? 2 : 5;
      for (const [a, b] of verts) for (const [p, q] of [[a + 1, b], [a, b + 1], [a + 1, b - 1]]) if (has(p, q)) {
        g.beginPath(); g.moveTo(X(a, b), Y(a, b)); g.lineTo(X(p, q), Y(p, q)); g.stroke();
      }
      g.restore();
    };
    const copies = (verts, f) => {
      for (let cj = -3; cj <= 3; cj++) for (let ci = -3; ci <= 3; ci++) {
        const vs = verts.map(([a, b]) => [a + 12 * ci, b + 4 * cj]);
        if (vs.some(([a, b]) => a >= G.i0 - 2 && a < G.i0 + G.c + 2 && b >= G.j0 - 2 && b < G.j0 + G.r + 2)) f(vs, ci === 0 && cj === 0);
      }
    };
    if (state.ghost) copies(state.ghost, (vs, home) => home && outline(vs, "rgba(156,193,255,0.10)", "rgba(156,193,255,0.8)", [5, 5]));
    if (state.shape) copies(state.shape, (vs, home) => {
      outline(vs, home ? "rgba(255,224,102,0.30)" : "rgba(255,224,102,0.12)", home ? "#ffe066" : "rgba(255,224,102,0.45)", []);
      if (home) vs.forEach(([a, b]) => lit.push(`${a},${b}`));
    });
    state.shapeLit = lit;
  }
  /** The lattice vertex nearest a screen point, with its pitch class and pitch. */
  function pickVertex(x, y) {
    const G = fetchGrid();
    const jf = (h / 2 + oy - y) / H3, if_ = (x - w / 2 - ox) / S - jf / 2;
    let best = null;
    for (const j of [Math.floor(jf), Math.ceil(jf)]) for (const i of [Math.floor(if_), Math.ceil(if_)]) {
      const d = Math.hypot(X(i, j) - x, Y(i, j) - y);
      if (!best || d < best.d) best = { i, j, d };
    }
    const i = best.i, j = best.j, inGrid = i >= G.i0 && i < G.i0 + G.c && j >= G.j0 && j < G.j0 + G.r;
    return { i, j, pc: inGrid ? at(G, G.pc, i, j) : (((9 + 7 * i + 3 * j) % 12) + 12) % 12, pitch: inGrid ? at(G, G.pitch, i, j) : null };
  }
  /** Scroll so lattice vertex (i, j) is in view (the composer follows its chords). */
  function reveal(i, j) {
    const x = X(i, j), y = Y(i, j), m = S * 1.2;
    if (x < m || x > w - m) ox += w / 2 - x;
    if (y < m || y > h - m) oy += h / 2 - y;
  }
  /** The triangle under a screen point: its triad, its three pitches, its cell. */
  function pick(x, y) {
    const G = fetchGrid();
    const jf = (h / 2 + oy - y) / H3, if_ = (x - w / 2 - ox) / S - jf / 2;
    const i = Math.floor(if_), j = Math.floor(jf), fi = if_ - i, fj = jf - j, up = fi + fj < 1;
    return { id: at(G, up ? G.up : G.down, i, j), pitches: triPitches(G, i, j, up), t: triT(G, i, j, up) };
  }
  let drag = null;
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 10) drag.moved = true;            // a click may wobble: only a real drag scrolls
    if (drag.moved) { ox = drag.ox + dx; oy = drag.oy + dy; draw(); }
  });
  cv.addEventListener("pointermove", (e) => {              // the composer's ghost shape follows the pointer
    if (drag || !state.onHover) return;
    const r = cv.getBoundingClientRect();
    state.onHover(pickVertex(e.clientX - r.left, e.clientY - r.top));
  });
  cv.addEventListener("pointerleave", () => state.onHover && state.onHover(null));
  const end = (e) => {
    const d = drag;
    drag = null;                               // first: a failed play must not leave it dragging
    if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId);
    if (d && !d.moved && e.type === "pointerup" && state.onPick) {
      const r = cv.getBoundingClientRect();
      try { state.onPick(pickVertex(e.clientX - r.left, e.clientY - r.top), e); } catch (err) { console.error(err); }
    } else if (d && !d.moved && e.type === "pointerup") {
      const r = cv.getBoundingClientRect(), p = pick(e.clientX - r.left, e.clientY - r.top);
      stopProgression();
      try { play(p.id, p.pitches, p.t); } catch (err) { $("status").textContent = `Error: ${err.message}`; console.error(err); }
    }
  };
  cv.addEventListener("pointerup", end);
  cv.addEventListener("pointercancel", end);
  cv.addEventListener("lostpointercapture", (e) => { drag = null; });
  addEventListener("resize", () => { size(); draw(); });
  size();
  return { draw, pick, pickVertex, reveal, size };
})();

// ---------------------------------------------------------------- piano
// The 88 keys, A0 (21) to C8 (108): a chord's keys go down as it sounds and
// fade as the next one comes.
const piano = (() => {
  const cv = $("piano"), g = cv.getContext("2d"), glow = new Float32Array(128);
  let held = new Set(), w = 0, h = 0;
  const black = (m) => [1, 3, 6, 8, 10].includes(m % 12);
  const whites = []; for (let m = 21; m <= 108; m++) if (!black(m)) whites.push(m);
  function size() {
    const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
    w = r.width; h = r.height; cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
  }
  function press(pitches) { held = new Set(pitches); for (const m of pitches) glow[m] = 1; }
  function draw() {
    const ww = w / whites.length, bw = ww * 0.62, bh = h * 0.6, xOf = new Map();
    g.clearRect(0, 0, w, h);
    whites.forEach((m, k) => {
      const x = k * ww, a = held.has(m) ? 1 : glow[m];
      xOf.set(m, x);
      g.fillStyle = a > 0.02 ? `rgba(255,224,102,${0.25 + 0.75 * a})` : "#e9ecf2";
      g.fillRect(x + 0.5, held.has(m) ? 2 : 0, ww - 1, h - (held.has(m) ? 2 : 0));
      if (m % 12 === 0) { g.fillStyle = "#6b7488"; g.font = "9px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(`C${m / 12 - 1}`, x + ww / 2, h - 5); }
    });
    for (let m = 21; m <= 108; m++) if (black(m)) {
      const x = xOf.get(m - 1) + ww - bw / 2, a = held.has(m) ? 1 : glow[m];
      g.fillStyle = a > 0.02 ? `rgba(240,200,60,${0.35 + 0.65 * a})` : "#1b1e27";
      g.fillRect(x, held.has(m) ? 2 : 0, bw, bh);
    }
    for (let m = 21; m <= 108; m++) if (!held.has(m)) glow[m] *= 0.92;
    requestAnimationFrame(draw);
  }
  addEventListener("resize", size);
  const tap = (pitches) => { for (const m of pitches) glow[m] = 1; };   // a melody note: a flash, not held
  // A key clicked: the composer puts its chord there (state.onPianoKey); elsewhere it just sounds.
  function keyAt(x, y) {
    const ww = w / whites.length, bw = ww * 0.62, bh = h * 0.6;
    if (y < bh) for (let m = 21; m <= 108; m++) if (black(m)) {
      const x0 = whites.indexOf(m - 1) * ww + ww - bw / 2;
      if (x >= x0 && x < x0 + bw) return m;
    }
    return whites[Math.max(0, Math.min(whites.length - 1, Math.floor(x / ww)))];
  }
  cv.style.cursor = "pointer";
  cv.addEventListener("pointerdown", (e) => {
    const r = cv.getBoundingClientRect(), m = keyAt(e.clientX - r.left, e.clientY - r.top);
    if (state.onPianoKey) state.onPianoKey(m);
    else { sound([m]); press([m]); }
  });
  return { press, tap, start: () => { size(); draw(); } };
})();

// ---------------------------------------------------------------- torus
// The keyboard glued up: 12 columns around the tube, 24 rows (6 octaves)
// around the ring, 576 triangles; the mesh, each triangle's chord and
// pitches all come from tonnetz.xtl (torus, cells).
const S = 4;                                   // mesh squares per lattice square
const torus = (() => {
  const cv = $("torus");
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.setPixelRatio(devicePixelRatio || 1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b3240);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const holder = new THREE.Group(); scene.add(holder);
  let geo = null, faceTri = null, cells = null, pos = null, nor = null, NK = 0;
  const centroid = [], labels = [], facesOf = [], all = [];
  let pulse = 0, aim = null, motion = "spin";                   // the struck triangle's flash, and where to turn
  let path = null;
  const orbit = { yaw: 0.5, pitch: 0.62, dist: 10.5, auto: true };
  const vtx = (l, k) => l * (NK + 1) + k;      // mesh vertex index
  /** Lattice vertex (i, j) of the torus as a point, pushed out by `out`. */
  function at(i, j, out = 0) {
    const v = vtx((((j % 4) + 4) % 4) * S, (((i % 12) + 12) % 12) * S);
    return new THREE.Vector3(pos.x[v] + out * nor.x[v], pos.y[v] + out * nor.y[v], pos.z[v] + out * nor.z[v]);
  }
  /** The three lattice vertices of torus triangle t, in tonnetz.xtl's order. */
  function corners(t) {
    const jc = Math.floor(t / 24), ic = Math.floor((t % 24) / 2), dn = t % 2;
    return [[ic + dn, jc], [ic + 1 - dn, jc + dn], [ic + dn, jc + 1]];
  }
  function build() {
    const m = query(`torus ${S} 3 1.25`);
    pos = { x: m.px, y: m.py, z: m.pz }; nor = { x: m.nx, y: m.ny, z: m.nz }; NK = 12 * S;
    cells = query("cells");
    faceTri = m.tri;
    for (let t = 0; t < 96; t++) facesOf.push([]);
    faceTri.forEach((t, f) => facesOf[t].push(f));
    const n = m.idx.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const v = m.idx[k];
      P.set([m.px[v], m.py[v], m.pz[v]], 3 * k); N.set([m.nx[v], m.ny[v], m.nz[v]], 3 * k);
    }
    geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    holder.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide,
      transparent: true, opacity: 0.9, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
    // the wireframe: a fine grid, and the lattice's three edge directions over it
    const NL = 4 * S, pt = (l, k) => { const v = vtx(l, k); return new THREE.Vector3(m.px[v], m.py[v], m.pz[v]); };
    const lines = (L, color, opacity) => {
      const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(L, 3));
      holder.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color, transparent: true, opacity })));
    };
    const fine = [], bold = [], seg = (L, a, b) => L.push(a.x, a.y, a.z, b.x, b.y, b.z);
    for (let l = 0; l <= NL; l++) for (let k = 0; k < NK; k++) seg(l % S ? fine : bold, pt(l, k), pt(l, k + 1));
    for (let k = 0; k <= NK; k++) for (let l = 0; l < NL; l++) seg(k % S ? fine : bold, pt(l, k), pt(l + 1, k));
    // the diagonals, (i+1, j) to (i, j+1): the major-third edges
    for (let ic = 0; ic < 12; ic++) for (let jc = 0; jc < 4; jc++)
      for (let q = 0; q < S; q++) seg(bold, pt(jc * S + q, (ic + 1) * S - q), pt(jc * S + q + 1, (ic + 1) * S - q - 1));
    lines(fine, 0x8d9bb0, 0.28);
    lines(bold, 0xc9d4e2, 0.75);
    // each triangle's middle, a little off the surface
    for (let t = 0; t < 96; t++) {
      const c = new THREE.Vector3();
      for (const [i, j] of corners(t)) c.add(at(i, j, 0.03));
      centroid.push(c.divideScalar(3));
    }
    // every note: lattice vertex (i, j), its pitch from the up triangle on it
    for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) {
      const m0 = cells.p1[2 * (j * 12 + i)], sp = label(noteName(m0), "#e7ecf3", "#3a4456");
      sp.position.copy(at(i, j, 0.09)); sp.userData.m = m0; sp.userData.ij = [i, j]; sp.visible = false;
      holder.add(sp); all.push(sp);
    }
    for (let k = 0; k < 3; k++) { const sp = label("", "#1a1a1a", "#7cffb2"); sp.visible = false; holder.add(sp); labels.push(sp); }
    path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7cffb2, transparent: true, opacity: 0.8 }));
    holder.add(path);
  }
  function label(text, ink, fill) {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    // depth-tested: a label on the far side is hidden by the torus
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: true, transparent: true }));
    sp.userData = { c, ink, fill }; setText(sp, text);
    sp.scale.setScalar(0.34); sp.renderOrder = 2;
    return sp;
  }
  function setText(sp, text) {
    const { c, ink, fill } = sp.userData, g = c.getContext("2d");
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 52, 0, 2 * Math.PI); g.fillStyle = fill; g.fill();
    g.fillStyle = ink; g.font = "600 46px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 64, 68); sp.material.map.needsUpdate = true;
  }
  const BASE = new THREE.Color(0x343d4e), MAJ = new THREE.Color(0xf2a65a), MIN = new THREE.Color(0x6aa9e9), HOT = new THREE.Color(0x7cffb2);
  function paint() {
    if (!geo) return;
    const col = geo.getAttribute("color"), hist = state.thist, cur = state.t, c = new THREE.Color();
    const tone = new Map();
    hist.forEach((t, k) => tone.set(t, hist.length - 1 - k));
    // the composer's shape: its vertices, folded onto the torus's 12 x 4
    const fold = ([a, b]) => `${((a % 12) + 12) % 12},${((b % 4) + 4) % 4}`;
    const sv = state.shape ? new Set(state.shape.map(fold)) : null;
    const inShape = (t) => sv && corners(t).every((v) => sv.has(fold(v)));
    for (let f = 0; f < faceTri.length; f++) {
      const t = faceTri[f], age = tone.has(t) ? tone.get(t) : 99;
      if (sv) c.copy(inShape(t) ? HOT : BASE);
      else if (t === cur) c.copy(HOT);
      else if (age < 10) c.copy(BASE).lerp(cells.id[t] & 1 ? MIN : MAJ, 0.8 - age * 0.07);
      else if (state.current !== null && cells.id[t] === state.current) c.copy(BASE).lerp(HOT, 0.12);
      else c.copy(BASE);
      for (let v = 0; v < 3; v++) col.setXYZ(3 * f + v, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
    const mode = $("labels").value;              // none, playing or all
    labels.forEach((sp) => (sp.visible = false));
    all.forEach((sp) => (sp.visible = mode === "all" || (sv && mode !== "none" && sv.has(fold(sp.userData.ij)))));
    if (sv) {                                   // the composer's chord: light its notes, turn to it, draw its path
      all.forEach((sp) => { const on = sv.has(fold(sp.userData.ij)); setText(sp, noteName(sp.userData.m)); sp.material.color.set(on ? 0xffffff : 0xdddddd); sp.scale.setScalar(on ? 0.42 : 0.34); });
      const c0 = new THREE.Vector3(); state.shape.forEach((v) => c0.add(at(v[0], v[1], 0)));
      c0.divideScalar(state.shape.length);
      if (motion === "follow") aim = { yaw: Math.atan2(c0.x, c0.z), pitch: 0.62 };
      const pts = (state.shapePath || []).slice(-16).map(([a, b]) => at(a, b, 0.05));
      path.geometry.dispose(); path.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : []);
      return;
    }
    if (cur !== null && mode !== "none") {
      corners(cur).forEach(([i, j], k) => {
        const sp = labels[k];
        setText(sp, noteName(cells[`p${k + 1}`][cur]));
        sp.position.copy(at(i, j, 0.1)); sp.visible = true;
      });
    }
    if (cur !== null) {                         // turn the struck triangle toward the viewer
      const c0 = centroid[cur];
      if (motion === "follow") aim = { yaw: Math.atan2(c0.x, c0.z), pitch: 0.62 };
      pulse = 1;
    }
    const pts = hist.slice(-16).map((t) => centroid[t]);
    path.geometry.dispose(); path.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : []);
  }
  function size() {
    const r = cv.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  const ease = (a, b, k) => a + (((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * k;
  function frame() {
    if (aim && !drag) {
      orbit.yaw = ease(orbit.yaw, aim.yaw, 0.06); orbit.pitch += (aim.pitch - orbit.pitch) * 0.06;
      if (Math.abs(ease(orbit.yaw, aim.yaw, 1) - orbit.yaw) < 0.002) aim = null;
    } else if (motion === "spin") orbit.yaw += 0.003;
    if (pulse > 0 && state.t !== null && geo) {   // the struck triangle flashes white, then settles to green
      pulse = Math.max(0, pulse - 0.025);
      const col = geo.getAttribute("color"), c = HOT.clone().lerp(new THREE.Color(0xffffff), pulse * 0.85);
      for (const f of facesOf[state.t]) for (let v = 0; v < 3; v++) col.setXYZ(3 * f + v, c.r, c.g, c.b);
      col.needsUpdate = true;
      const sc = 0.36 + 0.14 * pulse;
      labels.forEach((sp) => sp.visible && sp.scale.setScalar(sc));
    }
    const { yaw, pitch, dist } = orbit;
    camera.position.set(dist * Math.cos(pitch) * Math.sin(yaw), dist * Math.sin(pitch), dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  let drag = null;
  cv.addEventListener("pointerdown", (e) => { aim = null; drag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch }; if (motion === "spin") setMotion("still"); cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return;
    orbit.yaw = drag.yaw - (e.clientX - drag.x) * 0.008;
    orbit.pitch = Math.max(-1.45, Math.min(1.45, drag.pitch + (e.clientY - drag.y) * 0.008));
  });
  const end = () => { drag = null; cv.style.cursor = "grab"; };
  cv.addEventListener("pointerup", end);
  cv.addEventListener("pointercancel", end);
  cv.addEventListener("lostpointercapture", end);
  cv.addEventListener("dblclick", () => setMotion("spin"));
  // the motion button, round and round: spin (turns on its own), follow
  // (turns to each chord as it plays) and still (moves only when dragged)
  const MOTION = { spin: "\u21BB Spinning", follow: "\u25CE Following chords", still: "\u25A0 Still" };
  const NEXT = { spin: "follow", follow: "still", still: "spin" };
  function setMotion(m) { motion = m; aim = null; $("spin").textContent = MOTION[m]; $("spin").title = `click for: ${MOTION[NEXT[m]].slice(2).toLowerCase()}`; }
  $("spin").onclick = () => setMotion(NEXT[motion]);
  setMotion("spin");
  cv.addEventListener("wheel", (e) => { e.preventDefault(); orbit.dist = Math.max(4.5, Math.min(22, orbit.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  addEventListener("resize", size);
  return { build, paint, size, frame, cells: () => cells };
})();
const torusCells = () => torus.cells();

// ---------------------------------------------------------------- progressions
// [name, progression, beats per minute, beats per bar] (no tempo: the slider's,
// a chord a beat). "C:2" holds C for 2 beats; a chord longer than a bar is
// struck again each bar, as the piano notes die away.
const PRESETS = [
  ["I–V–vi–IV (pop)", "C G Am F"],
  ["Pachelbel's Canon, the ground once", "D A Bm F#m G D G A"],
  ["Hexatonic cycle: L P L P L P", "C LPLPLP"],
  ["Octatonic cycle: P R × 4", "C PRPRPRPR"],
  ["Circle of fifths", "C G D A E B F# C# Ab Eb Bb F C"],
  ["Chromatic mediants (film score)", "C Ab E C Em Cm Ab Fm C"],
  ["Minor plagal cadence", "C F Fm C"],
  ["ii–V–I in all three cycles", "Dm G C Fm Bb Eb Abm Db Gb"],
  ["R L chain (diatonic falling thirds)", "C RLRLRLR"],
];
// The chords of the holiday slide beds (examples/holiday_beds.py), each
// seventh or added note dropped to its triad, at the clips' own tempo and
// chord lengths: 30 seconds each.
const HOLIDAY = [
  ["Silent Night (Silent Snow, new-age piano)", "C:12 G:6 C:6 F:6 C:6 Dm:3 F:3 C:3 Am:3 G:6 C:9 G:3 C:6", 144, 3],
  ["O Tannenbaum (Evergreen Music Box, new-age music box)", "F:3 Dm:3 C:3 F:3 Bb:3 F:6 C:6 F:3 C:3 F:3", 72, 3],
  ["Shchedryk (Bell Carol, new-age bells)", "Gm:6 Eb:3 Gm:9 Eb:3 Gm:9 Eb:3 Gm:3 Eb:3 Gm:3 Cm:3 Gm:3 Cm:3 Gm:3 F:3 D:3 Gm:12", 144, 3],
  ["Jingle Bells (Sleigh Swing, jazz swing)", "G:2 E:2 Am:2 Bm:2 C:2 G:2 Am:2 D:2 C:2 A:2 Dm:2 Em:2 F:2 C:2 G:2 C:2 G:2 Em:2 G:2 C:2 Am:2 D:2 G:4", 96, 4],
  ["We Wish You a Merry Christmas (Merry Waltz, jazz waltz)", "G:3 C:3 A:3 D:3 B:3 Em:3 C:2 D:1 G:6 D:3 C:3 D:3 Em:3 Bm:3 C:1 Am:1 D:1 G:3 Em:3 Am:3 B:6 Bm:3 C:1 Am:1 D:1 G:6", 144, 3],
  ["God Rest Ye Merry, Gentlemen (Comfort and Joy, jazz minor swing)", "Em:4 Am:2 Em:4 G:2 Bm:2 B:2 Em:2 G:2 C:2 Em:2 C:2 G:2 Bm:2 B:2 G:2 C:2 Am:2 Em:2 C:1 Am:1 Em:1 B:1 Em:4", 96, 4],
  ["Deck the Halls (Holly Concerto, baroque)", "G:4 C:2 G:2 Am:2 G:2 C:1 D:1 G:2 Em:4 C:2 G:2 Am:2 D:2 Em:2 D:2 G:4 C:2 D:2 G:2 C:1 D:1 G:4", 96, 4],
  ["Joy to the World (Joyful Brass, brass and organ)", "D:1 A:1 D:1 G:1 D:1 A:1 D:2 G:3 A:2 D:5 Bm:2 D:2 A:2 Em:2 A:2 Em:2 A:2 D:2 G:2 D:2 Em:1 D:1 G:1 D:1 A:2 D:4", 96, 4],
  ["Hark! The Herald Angels Sing (Herald Choir, choral)", "G:2 Em:2 G:2 D:2 G:2 D:2 Em:2 G:2 Em:2 C:2 G:2 D:4 Bm:2 A:2 D:2 G:4 C:1 G:1 D:2 G:2 D:2 G:4", 96, 4],
  ["Greensleeves (Winter Greensleeves, renaissance)", "Am:3 C:3 G:3 Em:3 Am:3 F:3 E:3 Am:3 C:3 Em:3 G:3 Em:3 F:3 Dm:3 E:3 Am:6 Em:3 G:3 Em:3 Am:3 E:3 Am:6", 144, 3],
];
function parseChord(tok) {
  const m = /^([A-Ga-g])([#b]?)(m?)$/.exec(tok);
  if (!m) return null;
  const pc = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 2 * ((pc + 12) % 12) + (m[3] ? 1 : 0);
}
/** "C Am:2 F G" or "C LPLP" (a start chord, then P/L/R words, walked by
 *  X_eTaL): [{ id, beats }]. */
function parseProgression(text) {
  const out = [];
  for (const tok of text.trim().split(/\s+/).filter(Boolean)) {
    const [name, len] = tok.split(":"), beats = len ? Number(len) : 1;
    if (!(beats > 0)) throw new Error(`not a length: ${tok}`);
    if (/^[PLR]+$/i.test(name) && out.length) {
      const ts = [...name.toUpperCase()].map((c) => WORDS.indexOf(c) + 1).join(" ");
      out.push(...query(`walk ${out[out.length - 1].id} ${ts}`).walk.slice(1).map((id) => ({ id, beats })));
    } else {
      const id = parseChord(name);
      if (id === null) throw new Error(`not a chord: ${tok}`);
      out.push({ id, beats });
    }
  }
  return out;
}
let timer = null;
/** A fresh start: no chord, no trail, no faded history on either view. */
function clearHistory() {
  trail.length = 0; state.history.length = 0; state.thist.length = 0;
  state.current = null; state.t = null; state.pitches = []; state.sounding = [];
  piano.press([]); $("trail").textContent = "Play a chord or a progression."; $("now").textContent = "\u2013"; $("notes").textContent = "";
  flat.draw(); torus.paint();
}
function stopProgression() { clearTimeout(timer); timer = null; if (state.playing) piano.press([]); state.playing = false; $("play").textContent = "▶ Play"; $("play").classList.remove("on"); }
function runProgression(ids, bar = 4) {
  stopProgression();
  if (!ids.length) return;
  state.playing = true; $("play").textContent = "■ Stop"; $("play").classList.add("on");
  clearHistory();
  let k = 0;
  const step = () => {
    if (k === ids.length) {
      if (!$("loop").checked) { stopProgression(); return; }
      k = 0;
    }
    const { id, beats } = ids[k++], beat = 60000 / Number($("tempo").value);
    play(id);
    let left = beats;
    const hold = () => {                       // strike a long chord again each bar
      if (left > bar) { left -= bar; timer = setTimeout(() => { sound(state.sounding); hold(); }, bar * beat); }
      else timer = setTimeout(step, left * beat);
    };
    hold();
  };
  step();
}
// Classical pieces, longer: their chords dropped to triads (the Tonnetz has
// only major and minor), at a playing tempo. In the Toccata the diminished
// sevenths over the low D are shown as A, the dominant they stand for.
const CLASSICAL = [
  ["Pachelbel: Canon in D (c. 1690), the ground bass eight times (about 2 min 15 s)", "D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:8", 60, 4],
  ["Bach: Toccata and Fugue in D minor, BWV 565: opening, toccata, fugue, close (about 1 min 45 s)", "A:2 Dm:2 A:2 Dm:2 A:2 Dm:2 Dm:4 A:4 A:4 Dm:2 D:6 Dm:2 A:2 Dm:2 A:2 Dm:2 Gm:2 A:4 Dm:2 Bb:2 Gm:2 A:2 Dm:4 A:4 Dm:2 A:2 Dm:2 A:2 Am:2 E:2 Am:4 Dm:2 Gm:2 C:2 F:2 Bb:2 Gm:2 A:4 Dm:2 Bb:2 Gm:2 A:2 Bb:4 A:4 Gm:4 Dm:8", 72, 4],
  ["Bach: Jesu, Joy of Man's Desiring, BWV 147 (about 1 min)", "G:2 C:1 G:1 Em:2 C:1 G:1 Em:1 D:3 G:2 C:1 G:1 Em:1 G:1 C:1 G:1 D:1 G:2 Am:1 D:1 G:2 G:2 Am:1 G:2 Em:1 Am:1 G:2 D:3 Em:3 Am:1 D:2 G:2 C:1 G:1 Em:2 C:1 G:1 Em:1 D:3 G:2 C:1 G:1 Em:1 G:1 C:1 G:1 D:1 G:2 Am:1 D:1 G:2 G:2 Am:1 G:2 Em:1 Am:1 G:2 D:3 Em:3 Am:1 D:2 G:1 Am:1 G:1 D:1 G:6", 108, 3],
  ["Vivaldi: Spring from The Four Seasons, I (about 1 min)", "D:8 D:2 A:2 G:2 D:2 D:6 A:2 G:4 D:2 A:2 Bm:2 Em:2 F#:2 Bm:2 D:8 D:2 A:2 G:2 D:2 D:6 A:2 G:4 D:2 A:2 Bm:2 Em:2 F#:2 Bm:2 D:4 A:4 D:8", 96, 4],
  ["Dvorak: New World Symphony, Largo (about 1 min)", "D:2 Bm:2 D:2 A:2 D:2 G:2 A:2 D:2 G:2 A:2 G:2 Bm:2 Bm:2 D:4 A:2 Bm:2 G:2 F#m:4 D:2 Bm:2 D:2 A:2 D:2 G:2 A:2 D:2 G:2 A:2 G:2 Bm:2 Bm:2 D:4 A:2 Bm:2 G:2 F#m:4 D:2 A:2 D:8", 96, 4],
  ["Grieg: Morning Mood from Peer Gynt (about 1 min)", "D:3 Bm:3 Bm:3 D:3 F:3 Dm:3 Dm:3 F:3 G:3 Em:3 D:3 A:3 D:3 Bm:3 Bm:3 D:3 F:3 Dm:3 Dm:3 F:3 G:3 Em:3 D:3 A:3 D:6", 72, 3],
  ["Satie: Gymnopedie No. 1 (about 1 min)", "G:3 D:3 G:3 D:3 G:3 D:3 Em:3 D:3 Dm:3 Am:3 A:3 D:3 G:3 D:3 G:3 D:3 G:3 D:3 Em:3 D:3 Dm:3 Am:3 A:3 D:3 G:3 D:6", 72, 3],
];
const ALL = [...PRESETS, ...CLASSICAL, ...HOLIDAY];
function playPreset() {
  const [, text, bpm, bar] = ALL[$("preset").value];
  if (bpm) { $("tempo").value = bpm; $("bpm").textContent = bpm; }
  runProgression(parseProgression(text), bar || 4);
}

// ---------------------------------------------------------------- start
// GitHub Pages lets a browser keep the page for 10 minutes: when the live page
// names a newer script than this one, offer a reload.
async function checkVersion() {
  try {
    const html = await (await fetch(`${location.pathname}?v=${Date.now()}`, { cache: "no-store" })).text();
    const live = (html.match(/tonnetz\.js\?ts=(\d+)/) || [])[1];
    if (live && Number(live) > Number(VERSION)) {
      $("newer").innerHTML = 'A newer version of this page is out. <a href="#" id="reloadNow">Reload</a>';
      $("reloadNow").onclick = (e) => { e.preventDefault(); location.reload(); };
      $("newer").hidden = false;
    }
  } catch {}
}
async function main() {
  checkVersion();
  try {
    await init({ module_or_path: `./live/tonnetz_live_bg.wasm?ts=${VERSION}` });
    const hello = start();
    if (!hello.startsWith("ready")) throw new Error(hello);
    state.ready = true;
    $("status").textContent = "X_eTaL is running.";
    state.api = { query, schedule, stopAll, audio, sound, piano, flat, torus, noteName, NAMES, ctx: () => ctx };
    if (!$("preset")) {                         // the composer page: the views and the sound, its own controls
      torus.build(); torus.size(); torus.paint(); torus.frame();
      flat.size(); flat.draw(); piano.start();
      $("labels").onchange = () => torus.paint();
      dispatchEvent(new Event("tonnetz-ready"));
      return;
    }
    const groups = [["Tonnetz paths", PRESETS, 0], ["Classical, longer", CLASSICAL, PRESETS.length],
                    ["Holiday beds as chords", HOLIDAY, PRESETS.length + CLASSICAL.length]];
    for (const [label, list, off] of groups) {
      const og = document.createElement("optgroup"); og.label = label;
      list.forEach(([n, p], i) => og.append(new Option(list !== PRESETS ? n : `${n}: ${p}`, off + i)));
      $("preset").append(og);
    }
    torus.build(); torus.size(); torus.paint(); torus.frame();
    // a self-check for tests: every triangle sounds its own triad, every voicing too
    state.check = () => {
      const bad = [];
      for (let y = 20; y < 440; y += 17) for (let x = 20; x < 600; x += 23) {
        const p = flat.pick(x, y), notes = triad(p.id).notes;
        const tp = [1, 2, 3].map((k) => torusCells()[`p${k}`][p.t]).sort((x, y) => x - y);
        if (tp.some((m, n) => m !== p.pitches[n]) || torusCells().id[p.t] !== p.id) bad.push(["torus", x, y, p, tp]);
        if (p.pitches.some((m) => !notes.includes(m % 12)) || new Set(p.pitches.map((m) => m % 12)).size !== 3
            || Math.max(...p.pitches) - Math.min(...p.pitches) > 12 || p.pitches.some((m) => m < 21 || m > 108)) bad.push(["key", x, y, p]);
      }
      for (let id = 0; id < 24; id++) for (const prev of [[55, 60, 64], [62, 66, 69], [48, 52, 55]]) {
        const v = query(`near ${id} ${prev.join(" ")}`).near.slice(1), notes = triad(id).notes;
        if (v.slice(1).some((m) => !notes.includes(m % 12)) || v[0] % 12 !== triad(id).root) bad.push(["voice", id, prev, v]);
      }
      return bad;
    };
    flat.size(); flat.draw(); piano.start();
    $("labels").onchange = () => torus.paint();
    $("aboutBtn").onclick = () => $("about").showModal();
    $("aboutClose").onclick = () => $("about").close();
    $("play").onclick = () => (state.playing ? stopProgression() : playPreset());
    $("preset").onchange = () => { if (state.playing) playPreset(); else clearHistory(); };
    $("playCustom").onclick = () => {
      try { runProgression(parseProgression($("custom").value)); } catch (e) { $("trail").textContent = e.message; }
    };
    $("custom").addEventListener("keydown", (e) => { if (e.key === "Enter") $("playCustom").click(); e.stopPropagation(); });
    $("tempo").oninput = () => ($("bpm").textContent = $("tempo").value);
    document.querySelectorAll("button[data-t]").forEach((b) => (b.onclick = () => { stopProgression(); transform(Number(b.dataset.t)); }));
    addEventListener("keydown", (e) => {
      const t = WORDS.indexOf(e.key.toUpperCase()) + 1;
      if (t > 0 && !e.metaKey && !e.ctrlKey) { stopProgression(); transform(t); }
      if (e.key === " ") { e.preventDefault(); $("play").click(); }
    });
  } catch (e) {
    state.error = String(e);
    $("status").textContent = `Could not start: ${e.message || e}`;
    console.error(e);
  }
}
main();
