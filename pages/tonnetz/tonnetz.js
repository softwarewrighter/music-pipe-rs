// The Tonnetz page: draws what live/tonnetz.xtl (X_eTaL, as WebAssembly)
// answers and plays the pre-rendered chords. No music theory lives here.
import * as THREE from "three";
import init, { start, ask } from "./live/tonnetz_live.js";

const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const WORDS = ["P", "L", "R"];
const $ = (id) => document.getElementById(id);
const state = { ready: false, current: null, pitches: [], cell: null, history: [], playing: false, error: null };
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
// 48 recorded piano notes, MIDI 36 (C2) to 83 (B5): a chord is its notes
// started together, at the pitches the keyboard or the voice leading chose.
const noteName = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
let ctx = null, buffers = new Map(), voices = [], loading = null;
function audio() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  if (!loading) {
    loading = Promise.all([...Array(48).keys()].map(async (k) => {
      const data = await (await fetch(`notes/${36 + k}.mp3`)).arrayBuffer();
      buffers.set(36 + k, await ctx.decodeAudioData(data));
    }));
  }
  return loading;
}
async function sound(pitches) {
  await audio();
  const now = ctx.currentTime;
  for (const v of voices) { v.g.gain.setTargetAtTime(0, now, 0.07); v.s.stop(now + 0.5); }
  voices = pitches.filter((m) => buffers.has(m)).map((m) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffers.get(m);
    s.connect(g).connect(ctx.destination);
    g.gain.value = 0.34;
    s.start(now);
    return { s, g };
  });
}

// ---------------------------------------------------------------- playing
/** Play triad id. pitches: the keyboard's (that copy of the triangle);
 *  otherwise X_eTaL voices it nearest the last chord, root in the bass. */
function play(id, pitches = null, cell = null) {
  const prev = state.current;
  if (!pitches) {
    const last = state.pitches.length === 3 ? state.pitches : [55, 60, 64];
    pitches = query(`voice ${id} ${last.join(" ")}`).voice;
  }
  const upper = pitches.length === 4 ? pitches.slice(1) : pitches;
  state.current = id;
  state.pitches = [...upper].sort((a, b) => a - b);
  state.sounding = pitches;
  state.cell = cell;
  state.history.push(id);
  if (state.history.length > 64) state.history.shift();
  const t = triad(id);
  $("now").textContent = chordName(id);
  $("notes").textContent = pitches.map(noteName).join(" · ") + (t.minor ? "   minor Δ" : "   major ∇");
  let step = "";
  if (prev !== null) step = ` <i>${wordOf(query(`rel ${prev} ${id}`).rel[0])}</i> `;
  trail.push((trail.length ? step : "") + `<b>${chordName(id)}</b>`);
  if (trail.length > 40) trail.shift();
  $("trail").innerHTML = trail.join(" →");
  sound(pitches);
  flat.draw();
  torus.paint();
}
const trail = [];
function transform(t) { if (state.current !== null) play(triad(state.current)[WORDS[t - 1]]); }

// ---------------------------------------------------------------- flat keyboard
const flat = (() => {
  const cv = $("flat"), g = cv.getContext("2d");
  const S = 62, H3 = (S * Math.sqrt(3)) / 2;
  let ox = 0, oy = 0, w = 0, h = 0, grid = null, gridKey = "";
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
  /** A triangle's three pitches: its top vertex as seen from its own row. */
  function triPitches(G, i, j, up) {
    const vs = up ? [[i, j, 0], [i + 1, j, 0], [i, j + 1, 1]] : [[i + 1, j, 0], [i, j + 1, 1], [i + 1, j + 1, 1]];
    return vs.map(([a, b, top]) => at(G, top ? G.lift : G.pitch, a, b)).sort((p, q) => p - q);
  }
  function shade(id, G, i, j, up) {
    const cur = state.current, k = state.history.lastIndexOf(id), age = k < 0 ? 99 : state.history.length - 1 - k;
    if (id === cur) {
      const ps = triPitches(G, i, j, up), sp = state.pitches;
      return ps.every((p, n) => p === sp[n]) ? "#ffe066" : "rgba(255,224,102,0.22)";
    }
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
    const notes = state.current === null ? [] : triad(state.current).notes, sounding = state.sounding || [];
    g.textAlign = "center"; g.textBaseline = "middle";
    for (let j = G.j0; j < G.j0 + G.r; j++) for (let i = G.i0; i < G.i0 + G.c; i++) {
      const x = X(i, j), y = Y(i, j);
      if (x < -S || x > w + S || y < -S || y > h + S) continue;
      const pc = at(G, G.pc, i, j), m = at(G, G.pitch, i, j);
      const on = (sounding.includes(m) || sounding.includes(at(G, G.lift, i, j))) && notes.includes(pc), near = !on && notes.includes(pc);
      g.beginPath(); g.arc(x, y, 16, 0, 2 * Math.PI);
      g.fillStyle = on ? "#ffe066" : "#1d2130"; g.fill();
      g.strokeStyle = on ? "#fff3b0" : near ? "#c9b25a" : "#4a5370"; g.lineWidth = near ? 2.5 : 1.5; g.stroke();
      g.fillStyle = on ? "#1a1a1a" : "#e7e9ee";
      g.font = "600 13px system-ui, sans-serif"; g.fillText(NAMES[pc], x - 2, y);
      g.font = "500 9px system-ui, sans-serif"; g.fillText(String(Math.floor(m / 12) - 1), x + 9, y + 6);
    }
  }
  /** The triangle under a screen point: its triad, its three pitches, its cell. */
  function pick(x, y) {
    const G = fetchGrid();
    const jf = (h / 2 + oy - y) / H3, if_ = (x - w / 2 - ox) / S - jf / 2;
    const i = Math.floor(if_), j = Math.floor(jf), fi = if_ - i, fj = jf - j, up = fi + fj < 1;
    const pitches = triPitches(G, i, j, up);
    return { id: at(G, up ? G.up : G.down, i, j), pitches, cell: { i, j, up } };
  }
  let drag = null;
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) { ox = drag.ox + dx; oy = drag.oy + dy; draw(); }
  });
  cv.addEventListener("pointerup", (e) => {
    if (drag && !drag.moved) { const r = cv.getBoundingClientRect(); stopProgression(); const p = pick(e.clientX - r.left, e.clientY - r.top); play(p.id, p.pitches, p.cell); }
    drag = null;
  });
  addEventListener("resize", () => { size(); draw(); });
  size();
  return { draw, pick, size };
})();

// ---------------------------------------------------------------- torus
const torus = (() => {
  const cv = $("torus");
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.setPixelRatio(devicePixelRatio || 1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d12);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x202030, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 8, 6); scene.add(sun);
  const holder = new THREE.Group(); scene.add(holder);
  let geo = null, faceTri = null, centroid = new Map(), marker = null, path = null, labels = [];
  const orbit = { yaw: 0.6, pitch: 0.75, dist: 11, auto: true };

  function build() {
    const m = query("torus 10 3 1.25");
    const n = m.idx.length;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const v = m.idx[k];
      pos.set([m.px[v], m.py[v], m.pz[v]], 3 * k); nor.set([m.nx[v], m.ny[v], m.nz[v]], 3 * k);
    }
    faceTri = m.tri;
    geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    holder.add(mesh);
    // each triad's centre: the mean of its small triangles, pushed out a little
    const sum = new Map();
    for (let f = 0; f < faceTri.length; f++) {
      const id = faceTri[f], s = sum.get(id) || [0, 0, 0, 0];
      for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) s[d] += pos[9 * f + 3 * c + d];
      s[3] += 3; sum.set(id, s);
    }
    for (const [id, s] of sum) centroid.set(id, new THREE.Vector3(s[0] / s[3], s[1] / s[3], s[2] / s[3]));
    // the triangle edges of the lattice, drawn where the triad changes
    const edge = [];
    for (let f = 0; f < faceTri.length; f += 2) {
      // f and f+1 share a square's diagonal: a lattice edge if their triads differ
      if (faceTri[f] !== faceTri[f + 1]) edge.push(...pos.slice(9 * f, 9 * f + 3), ...pos.slice(9 * f + 6, 9 * f + 9));
    }
    // and the lattice's other two edge directions: every S-th row and column
    const S = 10, na = 3 * S, nb = 4 * S, P = (l, k) => {
      const v = l * (nb + 1) + k;
      return [m.px[v] + 0.004 * m.nx[v], m.py[v] + 0.004 * m.ny[v], m.pz[v] + 0.004 * m.nz[v]];
    };
    for (let l = 0; l <= na; l += S) for (let k = 0; k < nb; k++) edge.push(...P(l, k), ...P(l, k + 1));
    for (let k = 0; k <= nb; k += S) for (let l = 0; l < na; l++) edge.push(...P(l, k), ...P(l + 1, k));
    const eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute(edge, 3));
    holder.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0d0f16 })));
    // the 12 notes
    const nd = query("nodes 3 1.42");
    for (let k = 0; k < 12; k++) {
      const sp = label(NAMES[nd.pc[k]]);
      sp.userData.text = NAMES[nd.pc[k]];
      sp.position.set(nd.x[k], nd.y[k], nd.z[k]); sp.userData.pc = nd.pc[k];
      holder.add(sp); labels.push(sp);
    }
    marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
    marker.visible = false; holder.add(marker);
    path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75 }));
    holder.add(path);
  }
  function drawLabel(c, text, lit) {
    const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 54, 0, 2 * Math.PI); g.fillStyle = lit ? "#ffe066" : "#1d2130"; g.fill();
    g.lineWidth = 6; g.strokeStyle = lit ? "#fff3b0" : "#7d8bc0"; g.stroke();
    g.fillStyle = lit ? "#1a1a1a" : "#fff"; g.font = `600 ${text.length > 2 ? 40 : 50}px system-ui, sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 64, 68);
  }
  function label(text) {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    drawLabel(c, text, false);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: true }));
    sp.scale.set(0.5, 0.5, 0.5); sp.userData.canvas = c; sp.userData.shown = text;
    return sp;
  }
  /** A note label: its name, or the octaves sounding of it (C3 G4). */
  function setLabel(sp, sounding) {
    const ms = sounding.filter((m) => m % 12 === sp.userData.pc);
    const text = ms.length ? ms.map(noteName).join(" ") : sp.userData.text;
    if (text === sp.userData.shown) return;
    drawLabel(sp.userData.canvas, text, ms.length > 0);
    sp.material.map.needsUpdate = true; sp.userData.shown = text;
    const s = ms.length ? 0.62 + 0.22 * (ms.length - 1) : 0.5;
    sp.scale.set(s * (ms.length > 1 ? 1.6 : 1), s, s);
  }
  const MAJ = new THREE.Color(0xf2a65a), MIN = new THREE.Color(0x6aa9e9), HOT = new THREE.Color(0xffe066), BASE = new THREE.Color(0x2a2f3d);
  function paint() {
    if (!geo) return;
    const col = geo.getAttribute("color"), hist = state.history, cur = state.current, c = new THREE.Color();
    for (let f = 0; f < faceTri.length; f++) {
      const id = faceTri[f], k = hist.lastIndexOf(id), age = k < 0 ? 99 : hist.length - 1 - k;
      if (id === cur) c.copy(HOT);
      else c.copy(BASE).lerp(id & 1 ? MIN : MAJ, age < 8 ? 0.85 - age * 0.09 : 0.28);
      for (let v = 0; v < 3; v++) col.setXYZ(3 * f + v, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
    const notes = cur === null ? [] : triad(cur).notes;
    for (const sp of labels) setLabel(sp, state.sounding || []);
    if (cur !== null) { marker.visible = true; marker.position.copy(centroid.get(cur)).multiplyScalar(1.02); }
    const pts = hist.slice(-12).map((id) => centroid.get(id).clone().multiplyScalar(1.03));
    path.geometry.dispose(); path.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : []);
  }
  function size() {
    const r = cv.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  function frame() {
    if (orbit.auto) orbit.yaw += 0.0025;
    const { yaw, pitch, dist } = orbit;
    camera.position.set(dist * Math.cos(pitch) * Math.sin(yaw), dist * Math.sin(pitch), dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  let drag = null;
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch }; orbit.auto = false; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return;
    orbit.yaw = drag.yaw - (e.clientX - drag.x) * 0.008;
    orbit.pitch = Math.max(-1.45, Math.min(1.45, drag.pitch + (e.clientY - drag.y) * 0.008));
  });
  cv.addEventListener("pointerup", () => { drag = null; cv.style.cursor = "grab"; });
  cv.addEventListener("dblclick", () => { orbit.auto = true; });
  cv.addEventListener("wheel", (e) => { e.preventDefault(); orbit.dist = Math.max(5, Math.min(24, orbit.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  addEventListener("resize", size);
  return { build, paint, size, frame };
})();

// ---------------------------------------------------------------- progressions
const PRESETS = [
  ["I–V–vi–IV (pop)", "C G Am F"],
  ["Pachelbel's Canon", "D A Bm F#m G D G A"],
  ["Hexatonic cycle: L P L P L P", "C LPLPLP"],
  ["Octatonic cycle: P R × 4", "C PRPRPRPR"],
  ["Circle of fifths", "C G D A E B F# C# Ab Eb Bb F C"],
  ["Chromatic mediants (film score)", "C Ab E C Em Cm Ab Fm C"],
  ["Minor plagal cadence", "C F Fm C"],
  ["ii–V–I in all three cycles", "Dm G C Fm Bb Eb Abm Db Gb"],
  ["R L chain (diatonic falling thirds)", "C RLRLRLR"],
];
function parseChord(tok) {
  const m = /^([A-Ga-g])([#b]?)(m?)$/.exec(tok);
  if (!m) return null;
  const pc = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 2 * ((pc + 12) % 12) + (m[3] ? 1 : 0);
}
/** "C Am F G" or "C LPLP" (a start chord, then P/L/R words, walked by X_eTaL). */
function parseProgression(text) {
  const ids = [];
  for (const tok of text.trim().split(/\s+/).filter(Boolean)) {
    if (/^[PLR]+$/i.test(tok) && ids.length) {
      const ts = [...tok.toUpperCase()].map((c) => WORDS.indexOf(c) + 1).join(" ");
      ids.push(...query(`walk ${ids[ids.length - 1]} ${ts}`).walk.slice(1));
    } else {
      const id = parseChord(tok);
      if (id === null) throw new Error(`not a chord: ${tok}`);
      ids.push(id);
    }
  }
  return ids;
}
let timer = null;
function stopProgression() { clearTimeout(timer); timer = null; state.playing = false; $("play").textContent = "▶ Play"; $("play").classList.remove("on"); }
function runProgression(ids) {
  stopProgression();
  if (!ids.length) return;
  state.playing = true; $("play").textContent = "■ Stop"; $("play").classList.add("on");
  trail.length = 0; state.current = null; state.pitches = [];
  let k = 0;
  const step = () => {
    if (k === ids.length) {
      if (!$("loop").checked) { stopProgression(); return; }
      k = 0;
    }
    play(ids[k++]);
    timer = setTimeout(step, 60000 / Number($("tempo").value));
  };
  step();
}
function playPreset() { runProgression(parseProgression(PRESETS[$("preset").value][1])); }

// ---------------------------------------------------------------- start
async function main() {
  try {
    await init();
    const hello = start();
    if (!hello.startsWith("ready")) throw new Error(hello);
    state.ready = true;
    $("status").textContent = "X_eTaL is running.";
    PRESETS.forEach(([n, p], i) => $("preset").add(new Option(`${n}: ${p}`, i)));
    torus.build(); torus.size(); torus.paint(); torus.frame();
    // a self-check for tests: every triangle sounds its own triad, every voicing too
    state.check = () => {
      const bad = [];
      for (let y = 20; y < 440; y += 17) for (let x = 20; x < 600; x += 23) {
        const p = flat.pick(x, y), notes = triad(p.id).notes;
        if (p.pitches.some((m) => !notes.includes(m % 12)) || new Set(p.pitches.map((m) => m % 12)).size !== 3
            || Math.max(...p.pitches) - Math.min(...p.pitches) > 12 || p.pitches.some((m) => m < 36 || m > 83)) bad.push(["key", x, y, p]);
      }
      for (let id = 0; id < 24; id++) for (const prev of [[55, 60, 64], [62, 66, 69], [48, 52, 55]]) {
        const v = query(`voice ${id} ${prev.join(" ")}`).voice, notes = triad(id).notes;
        if (v.slice(1).some((m) => !notes.includes(m % 12)) || v[0] % 12 !== triad(id).root) bad.push(["voice", id, prev, v]);
      }
      return bad;
    };
    flat.size(); flat.draw();
    $("play").onclick = () => (state.playing ? stopProgression() : playPreset());
    $("preset").onchange = () => state.playing && playPreset();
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
