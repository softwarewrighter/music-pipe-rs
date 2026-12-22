# Generated music: video clips, game music, slide beds

Three Python scripts in `examples/` drive the pipeline stages to make finished
audio. They only use the Python standard library plus the stages in
`target/release`, fluidsynth, ffmpeg and sox. All seeds are fixed, so every
run reproduces the same files. Scripts are checked in; rendered audio is not
(everything goes to `work/`, which is gitignored except the preview page).

## Setup

```bash
cargo build --release
uv venv .venv
```

Tools: `fluidsynth`, `ffmpeg`, `sox` (game music Ogg files), and the soundfont
`~/github/softwarewrighter/midi-cli-rs/soundfonts/GeneralUser_GS.sf2`
(override with `SF2=/path/to/font.sf2`).

## 1. Upbeat video clips (10-15 s, one-shot)

```bash
.venv/bin/python examples/compose-upbeat.py
```

Nine pieces: five modern (neon-drive, disco-strut, pixel-quest, sunburst,
island-skank) and four ca. 1970 pre-disco / Loft-inspired (unity-train,
break-it-down, sunrise-drums, hammond-glide). Output: `work/preview/<name>.wav`
`.mid` `.png` `.json`, about -15 LUFS.

## 2. Game background music (loopable mood sets)

```bash
.venv/bin/python examples/game-music.py
```

Ten mood sets (calm, explore, sinister, battle, eerie, threat, puzzle, victory,
defeat, march). Each set has four separately composed phrases, each a
sample-exact seamless loop: A establish, B bed, C develop, D turnaround
(suggested plan A, B x2, C, D). Every set also has two tempo variants.

Compatibility contract, so switching sets is never jarring:

- every set is centred on D
- every phrase ends on an open A-sus chord; every set's A begins on D (V to I)
- tempos come from one family (72 / 96 / 108 / 144 BPM)
- one shared leitmotif, transformed per mode

Public-domain quotations (one per set, quiet, as a counter-melody) come from
`examples/pd-motifs.json`. **Bridges** are one-shot stingers for fast mood
changes: fade the current phrase at the next bar line (`bar_seconds`), start
the bridge, and start the target set's A at the bridge's `handoff_seconds`.

Output: `work/game-music/` with per-phrase `.wav` `.ogg` `.mid`, bridges,
transition demos, `tour.mp3` and `catalog.json` (sets, phrases, tempo variants,
quotes, bridges, contract) for the game to pick from.

## 3. Slide-transition beds (20-30 s, 5-second cells)

```bash
.venv/bin/python examples/video-beds.py
```

For videos that take 5-second windows of one clip for title and separator
slides: 0-5 for the opening, any n to n+5 for separators, L-5 to L for the
closing slide. Each clip is a run of 5-second cells:

| cell | role | content |
|---|---|---|
| first | motif | a public-domain tune stated plainly, downbeat at t = 0 |
| middle | bridges | answer phrase, dorian "shadow", lift to G, stop-time break; all different |
| last | denouement | the tune's head, final D chord struck 2.5 s before the end |

- 5 s is a whole number of bars (96 BPM: 2 bars, 144 BPM: 3 bars), so every
  cell start is a downbeat; at 96 BPM, 2.5-s steps are bar lines too.
- No bar repeats anywhere in a clip (the build prints `unique bars 1.00`).
- Every cell is levelled to the same loudness (-16 LUFS overall, true peak
  -1.5 dB), so any window can be used on its own.

Clips: sonata-sprint (Mozart K. 545), maple-strut (Joplin, Maple Leaf Rag),
soldiers-reel (Soldier's Joy), ode-arcade (Beethoven, Ode to Joy),
prelude-pulse (Bach, Prelude in C), minstrel-road (The Minstrel Boy).


Clips with a lull at every 5-s mark (30-35 s): hero-fanfare (Handel, Conquering
Hero, orchestral, 35 s), grenadier-stomp (British Grenadiers, brass-band march),
tyne-ferry (Water of Tyne, calm 6/8 folk), abercairney-drift (Niel Gow, lo-fi).
In the last beat or two of each cell (`lull_seconds`, 0.6-0.8 s) drums, bass and
accompaniment stop, only melody and pads hold, and the audio dips about 10 dB
before the next downbeat returns at full level (`lull_db` per cell in the
catalog). Build just these with
`.venv/bin/python examples/video-beds.py hero grenadiers tyne gow`.

Fifteen more lull clips, 30 s each, are in `examples/genre_beds.py` (melody,
chords, leads and accompaniment layers per cell; loaded by video-beds.py):

| genre | clips (build name) |
|---|---|
| classical (public domain, by hand) | canon-garden (canon), largo-home (largo), spring-court (spring), jesu-joy (jesu), slow-satie (gymnopedie), first-light (morning) |
| jazz (original) | blue-lamp (swing), harbor-bossa (bossa), window-waltz (waltz), rain-on-neon (noir), odd-hours (five) |
| new age (original) | still-water (stillwater), morning-harp (harp), aurora (aurora), kalimba-path (kalimba) |

Ten holiday lull clips, 30 s each, are in `examples/holiday_beds.py` (same
format, built with genre_beds' `mk()`). Every melody is public domain; the
arrangements, harmonies and linking phrases are ours, and no lyrics are used:

| clip (build name) | style | melody |
|---|---|---|
| silent-snow (silentnight) | new-age piano | Silent Night (Gruber, 1818) |
| evergreen-box (tannenbaum) | new-age music box | O Tannenbaum (German traditional) |
| bell-carol (bells) | new-age bells | Shchedryk, the Carol of the Bells tune (Leontovych, 1916; he died 1921) |
| sleigh-swing (jingle) | jazz swing, sleigh bells | Jingle Bells (Pierpont, 1857) |
| merry-waltz (merry) | jazz waltz | We Wish You a Merry Christmas (English traditional) |
| comfort-and-joy (godrest) | minor-key cool jazz | God Rest Ye Merry, Gentlemen (English traditional) |
| holly-concerto (deck) | baroque | Deck the Halls / Nos Galan (Welsh traditional) |
| joy-brass (joy) | brass, organ, choir | Joy to the World / Antioch (Lowell Mason, 1839) |
| herald-choir (hark) | choral | Hark! The Herald Angels Sing (Mendelssohn, 1840) |
| winter-greensleeves (greensleeves) | renaissance | Greensleeves / What Child Is This (English traditional) |

Output: `work/video-beds/<clip>.wav` `.mid` `.png` and `catalog.json` (cell
start/end, role, description and loudness per cell).

Cut one window (8 ms edge fades; middle windows also get a 0.4 s fade-out):

```bash
examples/slice-5s.sh work/video-beds/soldiers-reel.wav first
examples/slice-5s.sh work/video-beds/soldiers-reel.wav 10
examples/slice-5s.sh work/video-beds/soldiers-reel.wav last
```

## Public-domain quotations

`examples/extract-pd-motifs.py` writes `examples/pd-motifs.json` from the
music21 corpus (only needed to change the quotations):

```bash
uv pip install --python .venv/bin/python music21
.venv/bin/python examples/extract-pd-motifs.py
```

All sources are pre-1900 or traditional: Bach (Passion Chorale, Prelude in C),
Handel (See the Conquering Hero Comes), Mozart (K. 545), Joplin (Maple Leaf
Rag), Niel Gow, and traditional tunes (The British Grenadiers, The Minstrel
Boy, The Water of Tyne, Soldier's Joy). The Dies irae (chant) and the Ode to
Joy theme are not in the corpus and are written out by hand in the script.

## Preview page

`work/index.html` shows everything on one page: table of contents, video
clips, slide beds (click a cell to hear its 5-second window), game sets with
quotes, transition demos and bridges. Serve `work/` with
[basic-http-server](https://crates.io/crates/basic-http-server), which supports
HTTP range requests (needed for audio seeking). It binds one address, so run
it on IPv4 and IPv6 for `localhost` to work everywhere:

```bash
cargo install basic-http-server
basic-http-server -a 127.0.0.1:9431 work &
basic-http-server -a "[::1]:9431" work &
open http://localhost:9431/
```

## Tonnetz live demo

`pages/tonnetz/` (online at https://softwarewrighter.github.io/music-pipe-rs/tonnetz/)
has a flat, endlessly scrolling Tonnetz you play by clicking triangles (or
pressing P, L and R), an 88-key piano under it that shows the keys each chord
holds, and a 3D wireframe torus that lights up and turns to the chords of a
progression as it plays (presets, holiday-bed progressions, or your own, such
as `C Am F G`, `C:2 G:2 Am F` or `C LPLPLP`). "About & history" tells the
story from Euler (1739) to neo-Riemannian theory.

The keyboard's pitch rises to the right like a piano's: a fifth a column, so
12 columns span A0 to B7, and a minor third a row, in bands of 4 rows. The
torus is that 12 x 4 tile glued up: the columns the long way round (the
pitch rising to the one seam, B7 to A0), the rows around the tube, through
the hole. That is 96 chord triangles, every triad 4 times in 4 octaves.

The composer, `pages/tonnetz/compose.html`, builds chords from shapes on
the lattice (triangles, lines, diamonds), writes them in a small notation,
repeats phrases with a shift, adds a melody from the notes that fit, and
exports `seq` commands; see [tonnetz-composer.md](tonnetz-composer.md).

- `live/tonnetz.xtl`: the music theory, in X_eTaL (lattice and its pitches, triads, P/L/R,
  the shortest P/L/R word between two chords, the nearest torus copy of a chord,
  the torus mesh), compiled to
  WebAssembly with the X_eTaL interpreter by `scripts/build-tonnetz.sh`
  (needs the sibling checkout `../X_eTaL`; writes `pages/tonnetz/live/`).
  `cd live && printf 'triad 0\nwalk 0 2 1 2 1 2 1\nnear 0 55 60 64\nend\n' | cargo run --release`
  runs the same program natively.
- `examples/tonnetz-notes.py`: the 84 piano notes (C1 to B7) the page builds
  its chords from (`seq | to-midi`, FluidSynth, ffmpeg), written to
  `pages/tonnetz/notes/`. Each triangle sounds at its torus pitches, and a
  progression moves to the nearest copy of each next chord (`near`), root
  added in the bass:

```bash
.venv/bin/python examples/tonnetz-notes.py
scripts/build-tonnetz.sh
basic-http-server -a 127.0.0.1:8765 pages    # then open http://127.0.0.1:8765/tonnetz/
```
