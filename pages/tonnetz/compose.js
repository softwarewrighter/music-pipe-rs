// The Tonnetz composer: chords as shapes on the lattice, written in a small
// notation (the "line"), voiced, sequenced, given a melody and played on the
// explorer's 2D and 3D views (tonnetz.js, loaded first, exposes them as
// window.tonnetz.api). The shapes, keys and melody-note classes come from
// live/tonnetz.xtl (X_eTaL); this file parses, voices, schedules and draws.
const $ = (id) => document.getElementById(id);
let T = window.tonnetz;                         // set again at start: tonnetz.js may still be loading
const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const TPQ = 480;                                // seq ticks a beat

// ---------------------------------------------------------------- shapes
// Index = tonnetz.xtl's shape number; sym is how the line writes it after the
// root, alt the chord-symbol spelling it also takes.
const SHAPES = [
  { sym: "v", alt: "", name: "major triangle", hint: "points down: root, major third, fifth" },
  { sym: "^", alt: "m", name: "minor triangle", hint: "points up: root, minor third, fifth" },
  { sym: "-", alt: "sus2", name: "three to the right", hint: "a line of fifths: root, fifth, ninth (sus2)" },
  { sym: "/", alt: "dim", name: "three up-right", hint: "a line of minor thirds: diminished triad" },
  { sym: "\\", alt: "aug", name: "three up-left", hint: "a line of major thirds: augmented triad" },
  { sym: "</>", alt: "maj7", name: "two triangles on a / edge", hint: "major + the minor triangle beside its third: major seventh" },
  { sym: "<\\>", alt: "m7", name: "two triangles on a \\ edge", hint: "minor + the major triangle beside its third: minor seventh" },
  { sym: "<->", alt: "mM", name: "two triangles on a - edge", hint: "major and minor on the same root and fifth: both thirds" },
  { sym: "v/", alt: "7", name: "major with a / tail", hint: "major + a minor third over its fifth: dominant seventh" },
  { sym: "/^", alt: "m7b5", name: "a / line with a triangle", hint: "half-diminished seventh" },
  { sym: "//", alt: "dim7", name: "four up-right", hint: "four minor thirds: diminished seventh (it comes back round)" },
  { sym: "v-", alt: "add9", name: "major with a - tail", hint: "major + the next fifth: add nine" },
  { sym: "--", alt: "q", name: "four to the right", hint: "four fifths: quartal, sus2 add6" },
];
// Spellings, longest first so "m7b5" wins over "m7" over "m".
const SPELL = SHAPES.flatMap((s, k) => [[s.sym, k], ...(s.alt ? [[s.alt, k]] : [])])
  .sort((a, b) => b[0].length - a[0].length);
let OFFS = [], IVS = [];                        // per shape: lattice offsets, intervals (from X_eTaL)

// ---------------------------------------------------------------- the line
// A small notation, one token after another (| and lone commas are ignored,
// # starts a comment):
//   C^  Ebv  F#-  Bb</>  G7       a chord: root, then its shape (none: major)
//   ...'  ...,  ...!  ...:3        an octave up, down; root position; 3 beats
//   LPR                            neo-Riemannian steps from the last triad
//   .  .:2                         a rest
//   ( ... )*3@+P5                  a phrase 3 times, each a fifth higher
//                                  (@+N semitones, @-m3, @-, @/, @\ lattice steps)
//   bpm=96 beats=2 style=arp voice=smooth bass=on   settings, from there on
const INTERVALS = { m2: 1, M2: 2, m3: 3, M3: 4, P4: 5, TT: 6, P5: 7, m6: 8, M6: 9, m7: 10, M7: 11, P8: 12 };
function parseShift(s) {
  let m;
  if ((m = /^[+-]\d+/.exec(s))) return [Number(m[0]), m[0].length];
  if ((m = /^([+-]?)(m2|M2|m3|M3|P4|TT|P5|m6|M6|m7|M7|P8)/.exec(s))) return [(m[1] === "-" ? -1 : 1) * INTERVALS[m[2]], m[0].length];
  if ((m = /^[-/\\]+/.exec(s))) return [[...m[0]].reduce((a, c) => a + (c === "-" ? 7 : c === "/" ? 3 : -4), 0), m[0].length];
  return null;
}
function parseLine(text) {
  let i = 0;
  const err = (msg) => { const e = new Error(`${msg} (at character ${i + 1})`); e.at = i; throw e; };
  function seq(depth) {
    const out = [];
    for (;;) {
      while (i < text.length) {                  // spaces, bars, lone commas, comments
        if (/[\s|]/.test(text[i]) || (text[i] === "," && (i + 1 >= text.length || /\s/.test(text[i + 1])))) i++;
        else if (text[i] === "#") { while (i < text.length && text[i] !== "\n") i++; }
        else break;
      }
      if (i >= text.length) { if (depth) err("a ( is not closed"); return out; }
      const c = text[i], start = i, rest = text.slice(i);
      let m;
      if (c === "(") {
        i++;
        const body = seq(depth + 1);
        if (text[i] !== ")") err("expected )");
        i++;
        let times = 1, shift = 0;
        if ((m = /^\*(\d+)/.exec(text.slice(i)))) { times = Number(m[1]); i += m[0].length; }
        if (text[i] === "@") {
          i++;
          const p = parseShift(text.slice(i));
          if (!p) err("expected a shift after @, such as +P5, -m3, +2 or /");
          shift = p[0]; i += p[1];
        }
        out.push({ k: "group", body, times, shift, start, end: i });
      } else if (c === ")") {
        if (!depth) err("a ) without its (");
        return out;
      } else if ((m = /^(\w+)=([\w.+-]+)/.exec(rest))) {
        i += m[0].length; out.push({ k: "set", key: m[1], val: m[2], start, end: i });
      } else if ((m = /^([A-G])([#b]?)/.exec(rest))) {
        i += m[0].length;
        const root = (PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
        let shape = 0;
        const sp = SPELL.find(([s]) => text.startsWith(s, i) && !(s === "m" && /^maj/.test(text.slice(i))));
        if (sp) { shape = sp[1]; i += sp[0].length; }
        const ch = { k: "chord", root, shape, oct: 0, rootPos: false, beats: null, start };
        mods(ch);
        ch.end = i; out.push(ch);
      } else if ((m = /^[PLR]+/.exec(rest))) {
        i += m[0].length;
        const w = { k: "word", steps: [...m[0]].map((x) => "PLR".indexOf(x) + 1), beats: null, oct: 0, rootPos: false, start };
        mods(w); w.end = i; out.push(w);
      } else if (c === ".") {
        i++;
        const r = { k: "rest", beats: null, start };
        mods(r); r.end = i; out.push(r);
      } else err(`"${c}" is not a chord, a step word, a rest or a setting`);
    }
  }
  function mods(t) {
    for (let m; i < text.length;) {
      if (text[i] === "'") { t.oct++; i++; }
      else if (text[i] === ",") { t.oct--; i++; }          // written right after the chord: an octave down
      else if (text[i] === "!") { t.rootPos = true; i++; }
      else if ((m = /^:(\d+(\.\d+)?)/.exec(text.slice(i)))) { t.beats = Number(m[1]); i += m[0].length; }
      else break;
    }
  }
  return seq(0);
}

// ---------------------------------------------------------------- voicing
// Every close position of the chord (each inversion, each octave), or open
// (its second note an octave up); the one nearest the last chord, moved by
// the chord's octave marks, wins: fewest semitones, counted both ways.
function voicings(root, iv, spread) {
  const n = iv.length, out = [];
  for (let k = 0; k < n; k++) for (let o = 2; o <= 7; o++) {
    const base = root + iv[k] + 12 * o;
    let c = iv.map((x) => base + ((x - iv[k] + 12) % 12)).sort((a, b) => a - b);
    if (spread && n >= 3) c = [c[0], ...c.slice(2), c[1] + 12].sort((a, b) => a - b);
    if (c[0] >= 43 && c[c.length - 1] <= 96) out.push({ c, k });
  }
  return out;
}
const near = (a, b) => a.reduce((s, x) => s + Math.min(...b.map((y) => Math.abs(x - y))), 0);
function voice(root, shape, prev, mode, oct) {
  const iv = IVS[shape];
  const target = (prev && prev.length ? prev : [60, 64, 67]).map((p) => p + 12 * oct);
  let cands = voicings(root, iv, mode === "spread");
  if (mode === "root") cands = cands.filter((v) => v.k === 0);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const cost = mode === "root" ? (v) => Math.abs(mean(v.c) - mean(target)) : (v) => near(v.c, target) + near(target, v.c);
  return cands.reduce((b, v) => (cost(v) < cost(b) ? v : b)).c;
}
function bassOf(root, lowest) {
  let b = lowest - ((((lowest - root) % 12) + 12) % 12) - 12;
  while (b < 28) b += 12;
  return b;
}

// ---------------------------------------------------------------- lattice places
// pitch class of lattice vertex (i, j), as tonnetz.xtl has it
const pcAt = (i, j) => (((9 + 7 * i + 3 * j) % 12) + 12) % 12;
const hexd = (di, dj) => (Math.abs(di) + Math.abs(dj) + Math.abs(di + dj)) / 2;
/** The vertex of pitch class pc nearest (i0, j0) on the lattice. */
function nearestVertex(pc, i0, j0) {
  let best = null;
  for (let dj = -4; dj <= 4; dj++) for (let di = -8; di <= 8; di++) {
    if (pcAt(i0 + di, j0 + dj) !== pc) continue;
    const d = hexd(di, dj) + Math.abs(dj) * 0.01;
    if (!best || d < best.d) best = { i: i0 + di, j: j0 + dj, d };
  }
  return best;
}
const shapeVerts = (shape, i, j) => OFFS[shape].map(([a, b]) => [i + a, j + b]);
const chordName = (root, shape) => NAMES[root] + (SHAPES[shape].alt === "" ? "" : SHAPES[shape].alt === "q" ? "quartal" : SHAPES[shape].alt === "mM" ? "(b3/3)" : SHAPES[shape].alt);
const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const token = (root, shape) => NAMES[root] + SHAPES[shape].sym;

// ---------------------------------------------------------------- the piece
// The line, played out: every chord's notes, bass, lattice place and beats.
const song = { slots: [], bpm: 96, style: "block", error: null, melody: [], key: 0, keyAuto: true };
function evaluate(text) {
  const tree = parseLine(text);
  const set = { beats: 4, style: $("style").value, voice: $("voicing").value, bass: $("bass").checked ? "on" : "off" };
  let bpm = null, prev = null, last = null, anchor = [5, 1];
  const slots = [];
  const emit = (root, shape, t, off) => {
    const pcsIv = IVS[shape];
    let pitches = voice(root, shape, prev, t.rootPos ? "root" : set.voice, t.oct);
    const bass = set.bass === "on" ? bassOf(root, pitches[0]) : null;
    const v = nearestVertex(root, anchor[0], anchor[1]);
    anchor = [v.i, v.j];
    slots.push({ root, shape, beats: t.beats ?? set.beats, pitches, bass, style: set.style, anchor: [v.i, v.j],
      verts: shapeVerts(shape, v.i, v.j), pcs: pcsIv.map((x) => (root + x) % 12), name: chordName(root, shape),
      start: t.start, end: t.end, transposed: off });
    prev = pitches; last = { root, shape };
  };
  const run = (list, off) => {
    for (const t of list) {
      if (t.k === "group") for (let r = 0; r < t.times; r++) run(t.body, off + r * t.shift);
      else if (t.k === "set") {
        if (t.key === "bpm") bpm = Math.max(20, Math.min(240, Number(t.val)));
        else if (t.key === "beats") set.beats = Math.max(0.5, Number(t.val));
        else if (["style", "voice", "bass"].includes(t.key)) set[t.key] = t.val;
        else throw new Error(`no setting "${t.key}" (bpm, beats, style, voice, bass)`);
      } else if (t.k === "rest") slots.push({ rest: true, beats: t.beats ?? set.beats, start: t.start, end: t.end });
      else if (t.k === "chord") emit((t.root + off + 1200) % 12, t.shape, t, off);
      else if (t.k === "word") {
        if (!last || last.shape > 1) throw new Error("P, L and R need a major or minor triangle before them");
        const ids = T.api.query(`walk ${2 * last.root + last.shape} ${t.steps.join(" ")}`).walk.slice(1);
        ids.forEach((id, n) => emit(id >> 1, id & 1, { ...t, oct: n ? 0 : t.oct }, off));
      }
    }
  };
  run(tree, 0);
  return { slots, bpm };
}
function rebuild() {
  try {
    const { slots, bpm } = evaluate($("line").value);
    song.slots = slots; song.error = null;
    if (bpm) { song.bpm = bpm; $("tempo").value = bpm; $("bpm").textContent = bpm; }
    $("lineErr").textContent = "";
    // the melody keeps its notes chord by chord; each chord gets 2 steps a beat
    song.melody = slots.map((s, k) => {
      const n = Math.round(s.beats * 2), old = song.melody[k] || [];
      return Array.from({ length: n }, (_, q) => old[q] ?? 0);
    });
    detectKey();
  } catch (e) {
    song.error = e; $("lineErr").textContent = e.message;
  }
  drawTimeline(); drawMelody(); reading(); saveHash();
}

// ---------------------------------------------------------------- key and melody notes
// Keys 0-11 are major on C..B, 12-23 minor on C..B (X_eTaL's numbering).
const MINORISH = [1, 3, 6, 9, 10];               // the shapes with a minor third on the root
const keyName = (k) => (k < 12 ? `${NAMES[k]} major` : `${NAMES[k - 12]} minor`);
function detectKey() {
  const ch = song.slots.filter((s) => !s.rest), pcs = ch.flatMap((s) => s.pcs);
  if ($("key").value === "auto") {
    const f = ch[0], l = ch.at(-1), mi = (s) => (MINORISH.includes(s.shape) ? 1 : 0);
    song.key = pcs.length ? T.api.query(`key ${f.root} ${mi(f)} ${l.root} ${mi(l)} ${pcs.join(" ")}`).key[0] : 0;
  } else song.key = Number($("key").value);
  $("keyName").textContent = keyName(song.key) + ($("key").value === "auto" ? " (found)" : "");
}
const fitCache = new Map();
/** Each pitch class over slot s: 2 chord tone, 1 scale tone, 0 avoid/outside. */
function fit(s) {
  const k = `${song.key}:${s.pcs.join(",")}`;   // song.key 0-23: X_eTaL's fit takes major and minor
  if (!fitCache.has(k)) fitCache.set(k, T.api.query(`fit ${song.key} ${s.pcs.join(" ")}`).fit);
  return fitCache.get(k);
}
const LOW = 62, HIGH = 86;                       // the melody's range, D4 to D6
function melodyRows(s) {
  const f = fit(s), rows = [];
  for (let m = HIGH; m >= LOW; m--) if (f[m % 12] > 0) rows.push({ m, cls: f[m % 12] });
  return rows;
}
// A seeded melody: chord tones on the beats, scale steps between, a contour
// to aim at, and the last note on the home chord's tone.
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function generateMelody(only = null) {
  const rnd = mulberry(Number($("seed").value) || 1), dens = $("density").value, shape = $("contour").value;
  const total = song.slots.reduce((a, s) => a + s.beats, 0);
  let prev = 72, prev2 = 0, at = 0;
  song.slots.forEach((s, k) => {
    const steps = song.melody[k];
    if (only !== null && only !== k) { at += s.beats; return; }
    if (s.rest) { steps.fill(0); at += s.beats; return; }
    const rows = melodyRows(s), chordT = rows.filter((r) => r.cls === 2).map((r) => r.m), scaleT = rows.map((r) => r.m);
    for (let q = 0; q < steps.length; q++) {
      const beat = q % 2 === 0, prog = (at + q / 2) / Math.max(1, total);
      const aim = shape === "arch" ? 66 + 12 * Math.sin(Math.PI * prog) : shape === "rise" ? 64 + 14 * prog : shape === "fall" ? 78 - 14 * prog : 71;
      const onset = dens === "sparse" ? q % 4 === 0 : dens === "medium" ? beat || rnd() < 0.25 : rnd() < 0.85;
      if (!onset) { steps[q] = q === 0 ? 0 : -1; continue; }
      if (dens !== "sparse" && rnd() < 0.08 && q) { steps[q] = 0; continue; }
      const pool = beat ? chordT : scaleT;
      // steps over leaps, toward the contour, rarely the same note again (never three times)
      const pull = (m) => Math.abs(Math.abs(m - prev) - 2) * 0.7 + Math.abs(m - aim) * 0.3
        + (m === prev ? (m === prev2 ? 99 : 5) : 0) + rnd() * 3.5;
      const cand = pool.filter((m) => Math.abs(m - prev) <= (beat ? 7 : 4));
      const m = (cand.length ? cand : pool).reduce((b, x) => (pull(x) < pull(b) ? x : b));
      steps[q] = m; prev2 = prev; prev = m;
    }
    at += s.beats;
  });
  // close on a chord tone of the last chord, held
  const lastK = song.slots.map((s) => !s.rest).lastIndexOf(true);
  if (lastK >= 0 && (only === null || only === lastK)) {
    const st = song.melody[lastK], ct = melodyRows(song.slots[lastK]).filter((r) => r.cls === 2).map((r) => r.m);
    const rootT = ct.filter((m) => m % 12 === song.slots[lastK].root);
    const pick = (rootT.length ? rootT : ct).reduce((b, x) => (Math.abs(x - prev) < Math.abs(b - prev) ? x : b), ct[0]);
    const h = Math.min(st.length, 4);
    st.fill(-1, st.length - h); st[st.length - h] = pick;
  }
  drawMelody(); saveHash();
}

// ---------------------------------------------------------------- playing
// Every note of the piece as {t (beats), dur (beats), pitches, level}, and a
// mark where each chord starts (for the views).
function plan() {
  const ev = [], marks = [];
  let t = 0;
  song.slots.forEach((s, k) => {
    marks.push({ t, k });
    if (!s.rest) {
      const up = s.pitches, b = s.bass, L = 0.42;
      const hit = (at, dur, ps, lv = L) => ev.push({ t: t + at, dur, pitches: ps, level: lv });
      if (b !== null) for (let x = 0; x < s.beats; x += 4) hit(x, Math.min(4, s.beats - x), [b], 0.45);
      if (s.style === "arp") for (let x = 0, n = 0; x < s.beats - 1e-6; x += 0.5, n++) hit(x, 0.75, [up[n % up.length]], 0.4);
      else if (s.style === "alberti") {
        const lo = up[0], hi = up[up.length - 1], mid = up[Math.floor(up.length / 2)], pat = [lo, hi, mid, hi];
        for (let x = 0, n = 0; x < s.beats - 1e-6; x += 0.5, n++) hit(x, 0.6, [pat[n % 4]], 0.38);
      } else if (s.style === "waltz") {
        for (let x = 0; x < s.beats - 1e-6; x += 1) hit(x, 0.9, x % 3 === 0 ? [up[0]] : up.slice(1), x % 3 === 0 ? 0.45 : 0.32);
      } else for (let x = 0; x < s.beats; x += 4) hit(x, Math.min(4, s.beats - x), up);
    }
    // the melody: a note runs on through its -1 (held) steps
    const st = song.melody[k] || [];
    for (let q = 0; q < st.length; q++) if (st[q] > 0) {
      let n = 1; while (q + n < st.length && st[q + n] === -1) n++;
      ev.push({ t: t + q / 2, dur: n / 2, pitches: [st[q]], level: 0.7, mel: true });
    }
    t += s.beats;
  });
  return { ev: ev.sort((a, b) => a.t - b.t), marks, length: t };
}
const player = { on: false, timer: null, p: null, t0: 0, next: 0, mark: 0, spb: 0.6 };
async function playPiece(from = 0) {
  stop();
  if (song.error || !song.slots.length) return;
  await T.api.audio();
  const ctx = T.api.ctx();
  if (ctx.state !== "running") await ctx.resume();
  player.p = plan(); player.spb = 60 / Number($("tempo").value);
  const startBeat = player.p.marks[from]?.t ?? 0;
  player.t0 = ctx.currentTime + 0.12 - startBeat * player.spb;
  player.next = player.p.ev.findIndex((e) => e.t >= startBeat - 1e-6); if (player.next < 0) player.next = player.p.ev.length;
  player.mark = from; player.on = true;
  $("playBtn").textContent = "■ Stop"; $("playBtn").classList.add("on");
  player.timer = setInterval(tick, 40); tick();
}
function tick() {
  const ctx = T.api.ctx(), now = ctx.currentTime, P = player.p, spb = player.spb;
  while (player.next < P.ev.length && player.t0 + P.ev[player.next].t * spb < now + 0.3) {
    const e = P.ev[player.next++];
    T.api.schedule(e.pitches, player.t0 + e.t * spb, e.dur * spb, e.level);
    if (e.mel) setTimeout(() => T.api.piano.tap(e.pitches), Math.max(0, (player.t0 + e.t * spb - now) * 1000));
  }
  while (player.mark < P.marks.length && player.t0 + P.marks[player.mark].t * spb <= now + 0.02) show(P.marks[player.mark++].k);
  if (now > player.t0 + P.length * spb) {
    if ($("loopC").checked) { player.t0 += P.length * spb; player.next = 0; player.mark = 0; }
    else stop();
  }
}
function stop() {
  clearInterval(player.timer); player.on = false;
  T.api.stopAll(); T.api.piano.press([]);
  $("playBtn").textContent = "▶ Play"; $("playBtn").classList.remove("on");
}
/** Light chord k on the 2D and 3D views, the piano and the timeline. */
let selected = 0;
function show(k, sound = false) {
  const s = song.slots[k];
  if (!s) return;
  selected = k;
  document.querySelectorAll("#timeline .chip").forEach((c) => c.classList.toggle("now", Number(c.dataset.k) === k));
  if ($("chordTools")) drawChordTools();
  if (s.rest) { T.api.piano.press([]); $("cnow").textContent = "rest"; $("cnotes").textContent = ""; drawMelody(); return; }
  T.shape = s.verts;
  T.shapePath = [...(T.shapePath || []), s.anchor].slice(-16);
  T.api.flat.reveal(...s.anchor); T.api.flat.draw(); T.api.torus.paint();
  const all = s.bass !== null ? [s.bass, ...s.pitches] : s.pitches;
  T.api.piano.press(all);
  $("cnow").textContent = s.name;
  $("cnotes").textContent = `${SHAPES[s.shape].sym}  ·  ${all.map(T.api.noteName).join(" · ")}`;
  if (sound) T.api.sound(all);
  drawMelody();
}

// ---------------------------------------------------------------- drawing
function shapeIcon(k, size = 34) {
  const o = OFFS[k], pts = o.map(([a, b]) => [a + b / 2, -b * 0.866]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const sc = (size - 10) / Math.max(1.2, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const P = pts.map(([x, y]) => [size / 2 + (x - cx) * sc, size / 2 + (y - cy) * sc]);
  const key = new Set(o.map(([a, b]) => `${a},${b}`)), has = (a, b) => key.has(`${a},${b}`), idx = (a, b) => o.findIndex(([p, q]) => p === a && q === b);
  let svg = "";
  for (const [a, b] of o) {
    if (has(a + 1, b) && has(a, b + 1)) svg += `<polygon points="${[idx(a, b), idx(a + 1, b), idx(a, b + 1)].map((n) => P[n].join(",")).join(" ")}" fill="#6aa9e9" opacity=".55"/>`;
    if (has(a + 1, b) && has(a + 1, b - 1)) svg += `<polygon points="${[idx(a, b), idx(a + 1, b), idx(a + 1, b - 1)].map((n) => P[n].join(",")).join(" ")}" fill="#f2a65a" opacity=".55"/>`;
  }
  for (const [a, b] of o) for (const [p, q] of [[a + 1, b], [a, b + 1], [a + 1, b - 1]]) if (has(p, q)) {
    const A = P[idx(a, b)], B = P[idx(p, q)];
    svg += `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#e7e9ee" stroke-width="2"/>`;
  }
  P.forEach(([x, y], n) => (svg += `<circle cx="${x}" cy="${y}" r="${n ? 3 : 4.2}" fill="${n ? "#e7e9ee" : "#ffe066"}"/>`));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${svg}</svg>`;
}
let curShape = 0;
let lastPick = null;                            // where the last chord was put by a click: {i, j, pc}
/** A shape picked in the palette: heard and shown at once, on the last root
 *  clicked (or the last chord's, or C), so a click is never silent. */
function previewShape() {
  const last = song.slots.filter((s) => !s.rest).at(-1);
  const v = lastPick || (last ? { i: last.anchor[0], j: last.anchor[1], pc: last.root } : { i: 3, j: 1, pc: 0 });
  const s = SHAPES[curShape], name = chordName(v.pc, curShape);
  const fl = $("flat"); fl.classList.remove("prompt"); void fl.offsetWidth; fl.classList.add("prompt");   // look here next
  if ($("record").checked) {                    // a shape click adds it, on the current root
    T.onPick({ i: v.i, j: v.j, pc: v.pc });
    note(`Added ${name} (${s.name}) at the end. Click another shape to add it on the same root, or click a note on the Tonnetz lattice (it glows) or a piano key to add this shape on that note.`);
  } else {
    sounding(v, curShape);
    note(`${name}: ${s.name} (${s.hint}). Record is off, so nothing was added; click a note on the lattice or a piano key to hear it there.`);
  }
}
/** Sound shape k with its root at lattice vertex v, and light it everywhere. */
function sounding(v, k) {
  stop();
  const prev = v.near ? [v.near, v.near + 4, v.near + 7] : song.slots.filter((s) => !s.rest).at(-1)?.pitches;
  const pitches = voice(v.pc, k, prev, $("voicing").value, 0);
  const bass = $("bass").checked ? bassOf(v.pc, pitches[0]) : null;
  T.shape = shapeVerts(k, v.i, v.j); T.shapePath = [...(T.shapePath || []), [v.i, v.j]].slice(-16);
  T.api.flat.reveal(v.i, v.j); T.api.flat.draw(); T.api.torus.paint();
  const all = bass !== null ? [bass, ...pitches] : pitches;
  T.api.sound(all); T.api.piano.press(all);
  $("cnow").textContent = chordName(v.pc, k);
  $("cnotes").textContent = `${SHAPES[k].sym}  ·  ${all.map(T.api.noteName).join(" · ")}`;
}
function drawPalette() {
  $("palette").innerHTML = SHAPES.map((s, k) => `<button class="shape${k === curShape ? " on" : ""}" data-k="${k}" title="${esc(s.name)}: ${esc(s.hint)}. Key ${"1234567890-=["[k]}">
    ${shapeIcon(k)}<span><b>${esc(s.sym)}</b> ${s.alt ? `<i>${s.alt === "q" ? "quartal" : s.alt}</i>` : "<i>major</i>"}</span></button>`).join("");
  document.querySelectorAll("#palette .shape").forEach((b) => (b.onclick = () => { curShape = Number(b.dataset.k); drawPalette(); previewShape(); }));
  if ($("chordTools")) drawChordTools();
}
function drawTimeline() {
  const el = $("timeline");
  if (!song.slots.length) { el.innerHTML = '<span class="dim">Write a line above, or click the keyboard with Record on.</span>'; return; }
  const total = song.slots.reduce((a, s) => a + s.beats, 0);
  el.innerHTML = song.slots.map((s, k) => `<button class="chip${s.rest ? " rest" : ""}${k === selected ? " now" : ""}" data-k="${k}"
    style="flex:${s.beats} 0 ${Math.max(46, 30 * s.beats)}px" title="${s.rest ? "rest" : s.pitches.map(T.api.noteName).join(" ")} · ${s.beats} beats">
    ${s.rest ? `&middot;<small>${s.beats} beats</small>` : `<b>${s.name}</b><small>${s.beats} beat${s.beats === 1 ? "" : "s"} &middot; ${T.api.noteName(s.pitches[0])}&ndash;${T.api.noteName(s.pitches.at(-1))}</small>`}</button>`).join("");
  el.querySelectorAll(".chip").forEach((c) => {
    c.onclick = (e) => {
      const k = Number(c.dataset.k), s = song.slots[k];
      if (e.detail === 2 || e.shiftKey) { playPiece(k); return; }      // double-click: play from here
      stop(); show(k, true);
      note(`Chord ${k + 1}: ${s.rest ? "a rest" : s.name} is picked. Change it in Edit (left); double-click to play from here.`);
    };
    // drag a chord onto another to move it there
    c.draggable = true;
    c.ondragstart = (e) => { e.dataTransfer.setData("text/plain", c.dataset.k); e.dataTransfer.effectAllowed = "move"; };
    c.ondragover = (e) => { e.preventDefault(); c.classList.add("drop"); };
    c.ondragleave = () => c.classList.remove("drop");
    c.ondrop = (e) => { e.preventDefault(); c.classList.remove("drop"); moveTo(Number(e.dataTransfer.getData("text/plain")), Number(c.dataset.k)); };
  });
  drawChordTools();
  $("length").textContent = `${song.slots.length} chords, ${total} beats, ${(total * 60 / Number($("tempo").value)).toFixed(0)} s`;
}
// ---------------------------------------------------------------- one chord: move, delete, change
// A chord in the timeline is a piece of the line's text: these edit that text
// (through edit(), so Undo works and the change is heard). A chord inside a
// repeat ( ... )*3 is one piece of text for every time round.
function tokenOf(k) {
  const s = song.slots[k], text = $("line").value;
  if (!s) return null;
  const top = topTokens(text).find(([a, b]) => a <= s.start && s.end <= b);
  const inGroup = top && !(top[0] === s.start && top[1] === s.end);
  return { a: s.start, b: s.end, top, inGroup, text };
}
function cut(text, a, b) {                      // take text a..b out, with one side's spaces
  let x = a, y = b;
  while (y < text.length && text[y] === " ") y++;
  if (y === b) while (x > 0 && text[x - 1] === " ") x--;
  return text.slice(0, x) + text.slice(y);
}
function deleteChord(k) {
  const t = tokenOf(k); if (!t) return;
  const what = t.text.slice(t.a, t.b);
  edit(cut(t.text, t.a, t.b), `Deleted ${what}${t.inGroup ? " (from inside a repeat: every time round)" : ""}.`, { play: false });
  selected = Math.max(0, Math.min(k, song.slots.length - 1)); show(selected); drawTimeline();
}
function duplicateChord(k) {
  const t = tokenOf(k); if (!t) return;
  const what = t.text.slice(t.a, t.b);
  edit(t.text.slice(0, t.b) + " " + what + t.text.slice(t.b), `Duplicated ${what}.`);
  selected = k + 1; drawTimeline();
}
/** Move chord k one place left (-1) or right (+1): swap its text with its
 *  neighbour's (at the top of the line, a whole repeat counts as one). */
function moveChord(k, dir) {
  const t = tokenOf(k); if (!t) return;
  const [a, b] = t.inGroup ? [t.a, t.b] : t.top;
  const toks = t.inGroup ? [] : topTokens(t.text).filter(([x, y]) => !/^\w+=/.test(t.text.slice(x, y)));
  let n;
  if (t.inGroup) {                               // inside a repeat: swap with the neighbour in the same group
    const order = [...new Map(song.slots.filter((x) => x.start >= t.top[0] && x.end <= t.top[1]).map((x) => [x.start, x])).values()]
      .sort((p, q) => p.start - q.start);
    const at = order.findIndex((x) => x.start === t.a), o = order[at + dir];
    if (!o) { note("It is already at that end of its repeat."); return; }
    n = [o.start, o.end];
  } else {
    const at = toks.findIndex(([x, y]) => x === a && y === b), o = toks[at + dir];
    if (!o) { note(`It is already the ${dir < 0 ? "first" : "last"} chord.`); return; }
    n = o;
  }
  const [p, q] = dir < 0 ? [n, [a, b]] : [[a, b], n];
  const tx = t.text, A = tx.slice(p[0], p[1]), B = tx.slice(q[0], q[1]);
  edit(tx.slice(0, p[0]) + B + tx.slice(p[1], q[0]) + A + tx.slice(q[1]), `Moved ${tx.slice(a, b)} ${dir < 0 ? "left" : "right"}.`);
  selected = Math.max(0, Math.min(song.slots.length - 1, k + dir)); drawTimeline();
}
/** Drag and drop: chord `from` goes in front of chord `to`. */
function moveTo(from, to) {
  if (from === to) return;
  const f = tokenOf(from), g = tokenOf(to); if (!f || !g) return;
  const [a, b] = f.inGroup ? [f.a, f.b] : f.top, [c] = g.inGroup ? [g.a] : g.top;
  if (c >= a && c < b) return;
  const tx = f.text, piece = tx.slice(a, b);
  let out;
  if (c < a) out = tx.slice(0, c) + piece + " " + cut(tx.slice(c), a - c, b - c);
  else { const rest = cut(tx, a, b), shift = (tx.length - rest.length); out = rest.slice(0, c - shift) + piece + " " + rest.slice(c - shift); }
  edit(out.replace(/ +\n/g, "\n"), `Moved ${piece}.`);
}
/** Give chord k the shape picked in 1 (its root, beats and marks stay). */
function reshapeChord(k) {
  const t = tokenOf(k), s = song.slots[k]; if (!t || !s || s.rest) return;
  const tx = t.text, m = /^([A-G][#b]?)/.exec(tx.slice(t.a));
  if (!m) { note("P, L and R steps take their shape from the chord before; change that one."); return; }
  const i = t.a + m[0].length, sp = SPELL.find(([x]) => tx.startsWith(x, i) && !(x === "m" && /^maj/.test(tx.slice(i))));
  const j = i + (sp ? sp[0].length : 0);
  edit(tx.slice(0, i) + SHAPES[curShape].sym + tx.slice(j), `Chord ${k + 1} is now ${m[1]}${SHAPES[curShape].sym} (${chordName(s.root, curShape)}).`);
}
/** Change chord k's own marks in the line: octave (' and ,), beats (:N), root
 *  position (!), or its root by semitones; its shape stays. */
function editChord(k, change) {
  const t = tokenOf(k), s = song.slots[k]; if (!t || !s || s.rest) return;
  const tx = t.text, m = /^([A-G][#b]?)/.exec(tx.slice(t.a));
  if (!m) { note("This chord is a P, L or R step: change the chord it starts from, or write it out as a chord."); return; }
  const i = t.a + m[0].length, sp = SPELL.find(([x]) => tx.startsWith(x, i) && !(x === "m" && /^maj/.test(tx.slice(i))));
  const j = i + (sp ? sp[0].length : 0);
  let oct = 0, rootPos = false, beats = null, q = j;
  for (let mm; q < t.b;) {
    if (tx[q] === "'") { oct++; q++; } else if (tx[q] === ",") { oct--; q++; } else if (tx[q] === "!") { rootPos = true; q++; }
    else if ((mm = /^:(\d+(\.\d+)?)/.exec(tx.slice(q)))) { beats = Number(mm[1]); q += mm[0].length; } else break;
  }
  let root = s.root - (s.transposed % 12 + 12) % 12;         // the root as written (a repeat may have moved it)
  const c = { oct, rootPos, beats: beats ?? s.beats, root: (root + 12) % 12 };
  const what = change(c);
  const name = NAMES[(c.root + 120) % 12];
  const marks = (c.oct > 0 ? "'".repeat(c.oct) : ",".repeat(-c.oct)) + (c.rootPos ? "!" : "") + (beats !== null || c.beats !== s.beats ? `:${c.beats}` : "");
  edit(tx.slice(0, t.a) + name + tx.slice(i, j) + marks + tx.slice(q), `Chord ${k + 1}: ${what}.`);
  selected = k; drawTimeline();
}
function drawChordTools() {
  const s = song.slots[selected], el = $("chordTools");
  if (!s) { el.innerHTML = ""; return; }
  el.innerHTML = `<b>Chord ${selected + 1}: ${s.rest ? "rest" : s.name}</b>
    ${s.rest ? "" : `<span class="grp">octave <button data-a="up" title="an octave higher (adds ')">&#9650;</button><button data-a="down" title="an octave lower (adds ,)">&#9660;</button></span>
    <span class="grp">beats <button data-a="shorter">&minus;</button><b>${s.beats}</b><button data-a="longer">+</button></span>
    <span class="grp">root <button data-a="semidown" title="a semitone lower">&flat;</button><button data-a="semiup" title="a semitone higher">&sharp;</button></span>
    <label class="dim"><input type="checkbox" data-a="rootpos"${/!/.test($("line").value.slice(s.start, s.end)) ? " checked" : ""}> root position</label>`}
    <button data-a="left" title="Alt+Left">&#9664; Move left</button><button data-a="right" title="Alt+Right">Move right &#9654;</button>
    <button data-a="dup">&#10697; Duplicate</button>
    ${s.rest ? "" : `<button data-a="shape" title="give it the shape picked in 1">Make it ${esc(SHAPES[curShape].sym)} (${chordName(s.root, curShape)})</button>`}
    <button data-a="del" title="Delete or Backspace">&#10005; Delete</button>
    <span class="dim">or drag chords in the sequence to reorder them</span>`;
  el.querySelectorAll("input[data-a=rootpos]").forEach((x) => (x.onchange = () => editChord(selected, (c) => ((c.rootPos = x.checked), x.checked ? "root position" : "voiced smoothly"))));
  el.querySelectorAll("button").forEach((b) => (b.onclick = () => {
    const a = b.dataset.a;
    const half = (d) => (c) => ((c.root = (c.root + d + 12) % 12), `now ${NAMES[c.root]}`);
    if (a === "up") return editChord(selected, (c) => (c.oct++, "an octave higher"));
    if (a === "down") return editChord(selected, (c) => (c.oct--, "an octave lower"));
    if (a === "longer") return editChord(selected, (c) => ((c.beats = c.beats + (c.beats < 1 ? 0.5 : 1)), `${c.beats} beats`));
    if (a === "shorter") return editChord(selected, (c) => ((c.beats = Math.max(0.5, c.beats - (c.beats <= 1 ? 0.5 : 1))), `${c.beats} beats`));
    if (a === "semiup") return editChord(selected, half(1));
    if (a === "semidown") return editChord(selected, half(-1));
    if (a === "left") moveChord(selected, -1); else if (a === "right") moveChord(selected, 1);
    else if (a === "del") deleteChord(selected); else if (a === "dup") duplicateChord(selected); else if (a === "shape") reshapeChord(selected);
  }));
}
function drawMelody() {
  const s = song.slots[selected], st = song.melody[selected];
  const el = $("melody");
  if (!s || s.rest || !st) { el.innerHTML = '<span class="dim">Pick a chord in the timeline to write its melody.</span>'; return; }
  const rows = melodyRows(s);
  el.innerHTML = `<table><tr><th></th>${st.map((_, q) => `<th class="${q % 2 ? "off" : ""}">${q % 2 ? "&" : q / 2 + 1}</th>`).join("")}</tr>` +
    rows.map((r) => `<tr><th class="c${r.cls}">${T.api.noteName(r.m)}</th>${st.map((v, q) => {
      let on = v === r.m, held = false;
      if (v === -1) { let p = q; while (p > 0 && st[p] === -1) p--; held = st[p] === r.m; }
      return `<td class="c${r.cls}${on ? " on" : ""}${held ? " held" : ""}${q % 2 ? " off" : ""}" data-q="${q}" data-m="${r.m}"></td>`;
    }).join("")}</tr>`).join("") + "</table>";
  el.querySelectorAll("td").forEach((td) => (td.onclick = (e) => {
    const q = Number(td.dataset.q), m = Number(td.dataset.m);
    if (e.shiftKey && q > 0) st[q] = st[q] === -1 ? 0 : -1;               // shift-click: hold the note before
    else st[q] = st[q] === m ? 0 : m;
    if (st[q] > 0) T.api.schedule([m], T.api.ctx().currentTime + 0.01, 0.4, 0.7);
    drawMelody(); saveHash();
  }));
}

// ---------------------------------------------------------------- reading (the pretty-printer)
// The line as a musician would write it: chord symbols, Roman numerals in the
// key, or full names; or, literate, each line as typed with its reading below.
const LONG = ["major", "minor", "sus2", "diminished", "augmented", "major seventh", "minor seventh",
  "major-minor (both thirds)", "dominant seventh", "half-diminished seventh", "diminished seventh", "add nine", "quartal"];
// Roman numerals from the tonic: in a minor key III, VI and VII are the
// key's own (C, F and G in A minor), so they carry no flat.
const DEG = ["I", "bII", "II", "bIII", "III", "IV", "#IV", "V", "bVI", "VI", "bVII", "VII"];
const DEGMIN = ["I", "bII", "II", "III", "#III", "IV", "#IV", "V", "VI", "#VI", "VII", "#VII"];
function roman(s) {
  let r = (song.key < 12 ? DEG : DEGMIN)[(s.root - song.key + 24) % 12];
  const lower = [1, 3, 6, 9, 10].includes(s.shape);           // minor-third chords in lower case
  if (lower) r = r.replace(/[IV]+/, (x) => x.toLowerCase());
  return r + ["", "", "sus2", "\u00b0", "+", "maj7", "7", "(b3)", "7", "\u00f87", "\u00b07", "add9", "q"][s.shape];
}
const symbol = (s) => s.name;
const longName = (s) => `${NAMES[s.root]} ${LONG[s.shape]}`;
function readSlot(s, how) {
  if (s.rest) return "rest";
  return how === "roman" ? roman(s) : how === "long" ? longName(s) : symbol(s);
}
function reading() {
  const how = $("readHow").value, text = $("line").value, el = $("reading");
  const fmt = (s) => readSlot(s, how === "literate" ? "symbol" : how) + (s.beats !== 4 ? `<sub>${s.beats}</sub>` : "");
  if (song.error) { el.innerHTML = ""; return; }
  if (how !== "literate") {
    el.innerHTML = `<div class="read">${song.slots.map(fmt).join(" <span class=dim>&middot;</span> ")}</div>`;
    return;
  }
  // literate: each line of the text, then what it plays (a repeat shows once per time round)
  const lines = []; let at = 0;
  for (const src of text.split("\n")) { lines.push({ src, a: at, b: at + src.length }); at += src.length + 1; }
  el.innerHTML = lines.filter((l) => l.src.trim()).map((l) => {
    const ss = song.slots.filter((s) => s.start >= l.a && s.start < l.b);
    const romans = ss.map((s) => (s.rest ? "&middot;" : roman(s))).join(" ");
    const notes = ss.filter((s) => !s.rest).map((s) => s.pitches.map(T.api.noteName).join(" ")).join(" | ");
    return `<div class="lit"><pre class="src">${l.src.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>
      <div class="out"><b>${ss.map(fmt).join(" &middot; ") || "<span class=dim>(settings)</span>"}</b><br>
      <span class="dim">${romans}</span><br><span class="tag">${notes}</span></div></div>`;
  }).join("");
}
function readingText() {
  const how = $("readHow").value === "literate" ? "symbol" : $("readHow").value;
  return song.slots.map((s) => readSlot(s, how) + (s.beats !== 4 ? `:${s.beats}` : "")).join("  ");
}

// ---------------------------------------------------------------- patterns
// Higher-order: wrap the selected text (or the last N tokens) in a repeat
// that shifts each time, or insert a ready-made progression.
function topTokens(text) {
  const out = []; let depth = 0, start = -1;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? " ";
    if (c === "(") { if (!depth && start < 0) start = i; depth++; }
    else if (c === ")") depth--;
    else if (/\s/.test(c) && !depth) { if (start >= 0) { out.push([start, i]); start = -1; } }
    else if (start < 0) start = i;
  }
  return out;
}
// What Apply will do: the chords it takes (the last N, or the text selected in
// the line when "the selected text" is chosen) and what it puts there.
function patternPlan() {
  const ta = $("line"), text = ta.value, n = $("patN").value, times = Number($("patTimes").value), sh = $("patShift").value;
  let a, b;
  if (n === "sel") {
    a = ta.selectionStart; b = ta.selectionEnd;
    if (a === b) return { error: "Select some chords in the line first (drag across them)." };
  } else {
    const toks = topTokens(text).filter(([s, e]) => !/^\w+=/.test(text.slice(s, e)));
    if (!toks.length) return { error: "The line has no chords yet." };
    a = toks[Math.max(0, toks.length - Number(n))][0]; b = toks[toks.length - 1][1];
  }
  const body = text.slice(a, b).trim(), out = `(${body})*${times}${sh ? "@" + sh : ""}`;
  return { a, b, body, out, text: text.slice(0, a) + out + text.slice(b) };
}
function previewPattern() {
  const p = patternPlan(), esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  $("patPreview").innerHTML = p.error ? `<span class="dim">${p.error}</span>`
    : `Apply turns <code>${esc(p.body)}</code> into <code>${esc(p.out)}</code>`;
}
function applyPattern() {
  const p = patternPlan();
  if (p.error) { note(p.error); return; }
  edit(p.text, `Repeated ${p.body} ${$("patTimes").value} times${$("patShift").value ? ", moved " + $("patShift").selectedOptions[0].text : ""}.`);
}
// Every change to the line goes through here: it can be undone, the chords it
// made flash in the timeline, and (with "hear each change") it plays from there.
const undoStack = [];
function edit(text, message, { play = true } = {}) {
  const ta = $("line"), old = ta.value;
  if (text === old) return;
  undoStack.push(old); if (undoStack.length > 100) undoStack.shift();
  ta.value = text; rebuild();
  if (song.error) { note(`That made the line unreadable: ${song.error.message}`); return; }
  let at = 0; while (at < old.length && old[at] === text[at]) at++;
  let k = song.slots.findIndex((s) => s.end > at); if (k < 0) k = Math.max(0, song.slots.length - 1);
  flash(k);
  const hear = play && $("hear").checked;
  note(message + (hear ? ` Playing from chord ${k + 1}.` : ` Press Play, or double-click chord ${k + 1}, to hear it.`));
  if (hear) playPiece(k); else show(k);
}
function undo() {
  const t = undoStack.pop();
  if (t === undefined) { note("Nothing to undo."); return; }
  const ta = $("line"), cur = ta.value;
  ta.value = t; rebuild();
  let at = 0; while (at < t.length && t[at] === cur[at]) at++;
  const k = Math.max(0, song.slots.findIndex((s) => s.end > at));
  note("Undone." + ($("hear").checked ? ` Playing from chord ${k + 1}.` : ""));
  if ($("hear").checked) playPiece(k);
}
function note(text) { $("note").textContent = text; }
function flash(from) {
  document.querySelectorAll("#timeline .chip").forEach((c) => {
    if (Number(c.dataset.k) >= from) { c.classList.remove("new"); void c.offsetWidth; c.classList.add("new"); }
  });
}
const RECIPES = [
  ["Pop: I V vi IV", "Cv Gv A^ Fv"],
  ["Minor: i iv V i (A minor, with G# in E)", "A^ D^ Ev A^ F</> D^ Ev/ A^:8"],
  ["Andalusian cadence (A minor)", "beats=2 (A^ Gv Fv Ev)*2 A^:4"],
  ["Pachelbel's Canon", "beats=2 Dv Av B^ F#^ Gv Dv Gv Av"],
  ["Jazz ii V I, in sevenths", "D<\\> Gv/ C</>:8"],
  ["Hexatonic cycle (L P L P L P)", "Cv LPLPLP"],
  ["Octatonic cycle (P R x 4)", "Cv PRPRPRPR"],
  ["A phrase up by minor thirds (the / line)", "(Cv:2 A^:2)*4@+m3"],
  ["Falling fifths, in sevenths", "beats=2 (C</> F</>)*3@-M2 Cv:4"],
  ["Chromatic mediants (film)", "Cv Abv Ev Cv C^ Abv Ebv:8"],
  ["Every shape on C", "beats=2 Cv C^ C- C/ C\\ C</> C<\\> C<-> Cv/ C/^ C// Cv- C--"],
  ["Lines climbing: fifths, thirds", "beats=2 C- G- D- A- E/ G/ Bb/ C#/ Cv"],
  ["Diamonds: the three 2-triangle shapes", "beats=2 (C</> A<\\> F</> D<\\>)*2 Gv/ Cv:4"],
];

// ---------------------------------------------------------------- demos
// Whole pieces: the line (with its settings) and how to write its melody.
const DEMOS = [
  { name: "Canon in D, arpeggiated (Pachelbel)", line: "bpm=72 beats=2 style=arp\n(Dv Av B^ F#^ Gv Dv Gv Av)*2\nDv:8", density: "medium", contour: "arch", seed: 3 },
  { name: "Pop ballad, then up an octave", line: "bpm=76 style=alberti\nCv Gv A^ Fv\nCv' Gv A^ Fv\nCv/:2 Fv:2 Gv:4 Cv:8", density: "medium", contour: "rise", seed: 11 },
  { name: "Minor waltz (A minor)", line: "bpm=138 beats=3 style=waltz\nA^ D^ Ev/ A^ F</> D^ Ev/ A^:6\nC</> F</> B/^ Ev/ A^:9", density: "medium", contour: "arch", seed: 5 },
  { name: "Andalusian cadence (flamenco, A minor)", line: "bpm=96 beats=2 style=arp\n(A^ Gv Fv Ev)*3\nA^:8", density: "busy", contour: "fall", seed: 21 },
  { name: "Jazz ii-V-I down by whole tones", line: "bpm=100 style=block\n(D<\\>:2 Gv/:2 C</>:4)*3@-M2\nD<\\>:2 Gv/:2 C</>:8", density: "medium", contour: "level", seed: 8, key: "0" },
  { name: "Twelve-bar blues in sevenths", line: "bpm=112 style=arp\nCv/ Fv/ Cv/ Cv/ | Fv/ Fv/ Cv/ Cv/ | Gv/ Fv/ Cv/ Gv/\nCv/:8", density: "busy", contour: "arch", seed: 12, key: "0" },
  { name: "Hexatonic dream (film score: L P L P L P)", line: "bpm=66 beats=4 style=arp\nCv LPLPLP\nCv:8", density: "sparse", contour: "arch", seed: 2 },
  { name: "Octatonic tension (P R P R ...)", line: "bpm=88 beats=2 style=block\nCv PRPRPRPR\nCv:8", density: "medium", contour: "rise", seed: 4 },
  { name: "Rising by minor thirds (the / line), and home", line: "bpm=90 style=alberti\n(Cv:2 A^:2)*4@+m3\nFv Gv/ Cv:8", density: "medium", contour: "rise", seed: 9 },
  { name: "Diamonds: the three seventh-chord shapes", line: "bpm=84 beats=2 style=arp\n(C</> A<\\> F</> D<\\>)*2\nE<->:2 A<\\>:2 D<\\>:2 Gv/:2 C</>:8", density: "medium", contour: "arch", seed: 6 },
  { name: "Lines: fifths, then minor thirds, then major thirds", line: "bpm=80 beats=2 style=block\nC- G- D- A-\nC/ Eb/ F#/ A/\nC\\ C#\\ D\\ Eb\\ Cv:8", density: "sparse", contour: "level", seed: 14 },
  { name: "Quartal, modern (stacked fifths)", line: "bpm=70 beats=4 style=arp\nC-- F-- Bb-- Eb--\nAb-- Db-- Gv/ C--:8", density: "sparse", contour: "fall", seed: 17 },
  { name: "Silent Night chords (holiday, waltz)", line: "bpm=144 beats=3 style=waltz\nCv:12 Gv:6 Cv:6 Fv:6 Cv:6 Fv:6 Cv:6\nGv:6 Cv:6 Gv/:6 Cv:12", density: "sparse", contour: "arch", seed: 1 },
];
const WELCOME = { name: "the welcome piece (pop, sevenths, a moving pair, lines)", line: "bpm=84 beats=4 Cv A^ Fv Gv/ (C</>:2 A<\\>:2)*2@-P5 C-:2 G-:2 Cv:8", density: "medium", contour: "arch", seed: 7 };
function loadEmpty() {
  lastPick = null;
  stop();
  if ($("line").value.trim()) undoStack.push($("line").value);
  $("line").value = "bpm=90 beats=4\n"; song.melody = []; rebuild();
  T.shape = null; T.api.flat.draw(); T.api.torus.paint(); T.api.piano.press([]);
  note("An empty line. Pick a shape in 1 and click notes on the keyboard, or type chords such as Cv A^ Fv Gv/.");
  $("line").focus();
}
function loadDemo(k) {
  lastPick = null;
  const d = k === "welcome" ? WELCOME : DEMOS[k];
  if (!d) return;
  stop();
  if ($("line").value.trim()) undoStack.push($("line").value);
  $("line").value = d.line; $("density").value = d.density; $("contour").value = d.contour; $("seed").value = d.seed;
  $("key").value = d.key ?? "auto"; song.melody = [];   // a blues's sevenths, or a piece that changes key, would mislead the finder
  rebuild(); generateMelody(); show(0);
  note(`Loaded "${d.name}".` + ($("hear").checked ? " Playing it." : " Press Play to hear it."));
  if ($("hear").checked) playPiece(0);
}

// ---------------------------------------------------------------- export, link
function exportText() {
  const P = plan(), bpm = Number($("tempo").value);
  const tok = (ps, ticks, vel) => (ps.length > 1 ? `[${ps.map(T.api.noteName).join(",")}]` : T.api.noteName(ps[0])) + `/t${ticks}*${vel}`;
  const chords = [], mel = [];
  let mt = 0;
  song.slots.forEach((s) => {
    const ticks = Math.round(s.beats * TPQ);
    chords.push(s.rest ? `R/t${ticks}` : tok(s.bass !== null ? [s.bass, ...s.pitches] : s.pitches, ticks, 76));
  });
  for (const e of P.ev.filter((e) => e.mel)) {
    const at = Math.round(e.t * TPQ);
    if (at > mt) mel.push(`R/t${at - mt}`);
    mel.push(tok(e.pitches, Math.round(e.dur * TPQ), 92)); mt = at + Math.round(e.dur * TPQ);
  }
  const sf2 = 'SF2="${HOME}/github/softwarewrighter/midi-cli-rs/soundfonts/GeneralUser_GS.sf2"';
  const lines = [
    `# ${$("line").value.replace(/\s+/g, " ").trim()}`,
    `seq --notes "${chords.join(" ")}" --bpm ${bpm} --ch 0 --patch 0 --vel 76 > tonnetz-chords.jsonl`,
  ];
  if (mel.length) lines.push(`seq --notes "${mel.join(" ")}" --bpm 0 --ch 1 --patch 0 --vel 92 > tonnetz-melody.jsonl`);
  lines.push(`cat tonnetz-chords.jsonl${mel.length ? " tonnetz-melody.jsonl" : ""} | viz | to-midi --out tonnetz-song.mid`, sf2,
    'fluidsynth -ni -F tonnetz-song.wav "$SF2" tonnetz-song.mid');
  return lines.join("\n");
}
function saveHash() {
  const mel = song.melody.map((st) => st.map((v) => (v === -1 ? "-" : v === 0 ? "" : v)).join(".")).join("|");
  const h = new URLSearchParams({ line: $("line").value, mel, key: $("key").value, bpm: $("tempo").value, style: $("style").value, voice: $("voicing").value });
  history.replaceState(null, "", "#" + h.toString());
}
function loadHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has("line")) $("line").value = h.get("line");
  for (const [k, id] of [["key", "key"], ["style", "style"], ["voice", "voicing"]]) if (h.has(k)) $(id).value = h.get(k);
  if (h.has("bpm")) { $("tempo").value = h.get("bpm"); $("bpm").textContent = h.get("bpm"); }
  if (h.has("mel")) song.melody = h.get("mel").split("|").map((s) => s.split(".").map((v) => (v === "-" ? -1 : v === "" ? 0 : Number(v))));
}

// ---------------------------------------------------------------- start
function start() {
  T = window.tonnetz;
  const sh = T.api.query("shapes");
  OFFS = SHAPES.map(() => []); IVS = SHAPES.map(() => []);
  sh.sk.forEach((k, n) => { OFFS[k].push([sh.di[n], sh.dj[n]]); IVS[k].push(sh.iv[n]); });
  IVS = IVS.map((iv) => [...iv].sort((a, b) => a - b));
  $("recipe").innerHTML = '<option value="">insert a progression&hellip;</option>' + RECIPES.map(([n, l], k) => `<option value="${k}">${n}: ${l}</option>`).join("");
  $("key").innerHTML = '<option value="auto">find it</option><optgroup label="major">' + NAMES.map((n, k) => `<option value="${k}">${n} major</option>`).join("")
    + '</optgroup><optgroup label="minor">' + NAMES.map((n, k) => `<option value="${k + 12}">${n} minor</option>`).join("") + "</optgroup>";
  drawPalette();
  if (!location.hash) $("line").value = WELCOME.line;
  loadHash();
  rebuild();
  if (!song.melody.some((st) => st.some((v) => v))) generateMelody();
  show(0); previewPattern();

  // the lattice: click a note to put the shape there (and to the line, recording)
  T.onHover = (v) => { T.ghost = v ? shapeVerts(curShape, v.i, v.j) : null; T.api.flat.draw(); };
  // a piano key: its note is the root, at the lattice place nearest the last
  // chord, voiced round the key that was pressed
  T.onPianoKey = (m) => {
    const last = song.slots.filter((x) => !x.rest).at(-1), a = lastPick || (last ? { i: last.anchor[0], j: last.anchor[1] } : { i: 3, j: 1 });
    const v = nearestVertex(m % 12, a.i, a.j);
    T.onPick({ i: v.i, j: v.j, pc: m % 12, near: m });
  };
  T.onPick = (v) => {
    lastPick = v;
    sounding(v, curShape);
    if (!$("record").checked) note(`${chordName(v.pc, curShape)}. Turn on record to add it to the line.`);
    if ($("record").checked) {
      const ta = $("line"), b = Number($("recBeats").value), t = token(v.pc, curShape) + (b ? `:${b}` : "");
      edit(ta.value.replace(/\s*$/, "") + " " + t, `Added ${t} at the end.`, { play: false });
      selected = song.slots.length - 1; drawTimeline(); drawMelody(); flash(selected);
    }
  };

  let typing = null;
  $("line").addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(() => { rebuild(); if (!song.error) note("Typed changes are read as you go: Ctrl+Enter plays the line, or double-click a chord to play from it."); }, 250);
  });
  $("line").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { rebuild(); playPiece(); } });
  $("playBtn").onclick = () => (player.on ? stop() : playPiece());
  const reHear = (what) => {
    if (player.on) { playPiece(Math.max(0, player.mark - 1)); note(`${what}: playing on from here.`); }
    else if ($("hear").checked) { playPiece(selected); note(`${what}: playing from chord ${selected + 1}.`); }
  };
  $("tempo").oninput = () => { $("bpm").textContent = $("tempo").value; drawTimeline(); saveHash(); };
  $("tempo").onchange = () => reHear(`Tempo ${$("tempo").value}`);
  for (const id of ["style", "voicing", "bass", "key"]) $(id).onchange = () => { fitCache.clear(); rebuild(); reHear("Changed"); };
  $("clearBtn").onclick = () => { stop(); edit("", "Cleared (Undo brings it back).", { play: false }); song.melody = []; };
  $("patApply").onclick = applyPattern;
  $("demo").innerHTML = '<option value="">choose&hellip;</option><option value="empty">an empty line</option>'
    + `<option value="welcome">${WELCOME.name}</option><optgroup label="demo pieces">`
    + DEMOS.map((d, k) => `<option value="${k}">${d.name}</option>`).join("") + "</optgroup>";
  $("demo").onchange = () => {
    const v = $("demo").value;
    if (v === "empty") loadEmpty(); else if (v === "welcome") loadDemo("welcome"); else if (v !== "") loadDemo(Number(v));
    $("demo").value = "";
  };
  $("demoPlay").onclick = () => loadDemo(Math.floor(Math.random() * DEMOS.length));
  const recipe = () => RECIPES[Number($("recipe").value)];
  $("recipeAdd").onclick = () => {
    const r = recipe(); if (!r) { note("Choose a progression in the menu first."); return; }
    const t = $("line").value;
    edit((t.trim() ? t.replace(/\s*$/, "") + "\n" : "") + r[1], `Added "${r[0]}" at the end.`);
  };
  $("recipeReplace").onclick = () => {
    const r = recipe(); if (!r) { note("Choose a progression in the menu first."); return; }
    edit(r[1], `The line is now "${r[0]}".`);
  };
  for (const id of ["patN", "patTimes", "patShift"]) $(id).onchange = previewPattern;
  for (const ev of ["select", "keyup", "mouseup", "input"]) $("line").addEventListener(ev, () => $("patN").value === "sel" && previewPattern());
  $("undoBtn").onclick = undo;
  $("genAll").onclick = () => { generateMelody(); note("A new melody for the whole piece."); if ($("hear").checked) playPiece(0); };
  $("genOne").onclick = () => { generateMelody(selected); note(`A new melody for chord ${selected + 1}.`); if ($("hear").checked) playPiece(selected); };
  $("dice").onclick = () => { $("seed").value = 1 + Math.floor(Math.random() * 9999); generateMelody(); note(`Melody seed ${$("seed").value}.`); if ($("hear").checked) playPiece(0); };
  $("fromSel").onclick = () => playPiece(selected);
  $("melClear").onclick = () => { song.melody.forEach((st) => st.fill(0)); drawMelody(); saveHash(); };
  $("melClearOne").onclick = () => { song.melody[selected]?.fill(0); drawMelody(); saveHash(); };
  $("exportBtn").onclick = () => { $("exportOut").textContent = exportText(); $("exportBox").hidden = false; };
  $("copyExport").onclick = () => navigator.clipboard.writeText($("exportOut").textContent);
  $("copyLink").onclick = () => { saveHash(); navigator.clipboard.writeText(location.href); $("copyLink").textContent = "Link copied"; setTimeout(() => ($("copyLink").textContent = "Copy link"), 1500); };
  $("readHow").onchange = reading;
  $("copyReading").onclick = () => navigator.clipboard.writeText(readingText());
  $("helpBtn").onclick = () => $("help").showModal();
  $("helpLink").onclick = (e) => { e.preventDefault(); $("help").showModal(); };
  $("helpClose").onclick = () => $("help").close();
  addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.metaKey || e.ctrlKey) return;
    const k = "1234567890-=[".indexOf(e.key);
    if (k >= 0) { curShape = k; drawPalette(); previewShape(); }
    if (e.key === " ") { e.preventDefault(); $("playBtn").click(); }
    if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); moveChord(selected, 1); return; }
    if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); moveChord(selected, -1); return; }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); deleteChord(selected); return; }
    if (e.key === "ArrowRight") { show(Math.min(song.slots.length - 1, selected + 1), true); drawChordTools(); }
    if (e.key === "ArrowLeft") { show(Math.max(0, selected - 1), true); drawChordTools(); }
  });
  window.composer = { song, parseLine, evaluate, exportText, SHAPES, OFFS: () => OFFS, IVS: () => IVS };
}
if (window.tonnetz && window.tonnetz.api) start(); else addEventListener("tonnetz-ready", start, { once: true });
