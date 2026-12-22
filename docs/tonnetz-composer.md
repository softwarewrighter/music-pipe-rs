# Tonnetz composer: design

`pages/tonnetz/compose.html` (online at
https://softwarewrighter.github.io/music-pipe-rs/tonnetz/compose.html) is a
chord keyboard built on shapes, not keys. It reuses the explorer's flat
Tonnetz, torus, 88-key piano and piano samples (`tonnetz.js`), and adds its own
controls (`compose.js`). The shapes, keys and melody-note classes come from
`live/tonnetz.xtl` (X_eTaL, compiled to WebAssembly).

## Chords are shapes

On the lattice a step right is a fifth (+7), up-right a minor third (+3) and
up-left a major third down (-4). Any connected set of points is a chord; the
composer offers the small ones, each written as a root letter and a symbol:

| points | shape | notation | on C |
|---|---|---|---|
| 3 | triangle pointing down | `Cv` (or `C`) | C major |
| 3 | triangle pointing up | `C^` (or `Cm`) | C minor |
| 3 | line right (fifths) | `C-` | C G D, sus2 |
| 3 | line up-right (minor thirds) | `C/` | diminished |
| 3 | line up-left (major thirds) | `C\` | augmented |
| 4 | two triangles on a / edge | `C</>` | Cmaj7 (an L pair) |
| 4 | two triangles on a \ edge | `C<\>` | Cm7 (an R pair) |
| 4 | two triangles on a - edge | `C<->` | both thirds (a P pair) |
| 4 | triangle with a / tail | `Cv/` (or `C7`) | dominant seventh |
| 4 | / line with a triangle | `C/^` (or `Cm7b5`) | half-diminished |
| 4 | four up-right | `C//` (or `Cdim7`) | diminished seventh |
| 4 | triangle with a - tail | `Cv-` (or `Cadd9`) | add nine |
| 4 | four right | `C--` | quartal |

The letter is always the root: for a triangle, the left end of its flat (fifth)
side. Two triangles can share any of the three edge directions, so there are
three diamonds, and each is a different seventh chord. Not yet offered: the
three dyads (edges), bent three-point paths (shell voicings such as C E B),
three-triangle strips (ninth chords), the hexagon around a point, and the
major scale as a seven-point patch.

## The line (a small notation)

The progression is text, so it can be edited, shared in a link and exported:

| write | means |
|---|---|
| `C^ Ebv F#- Bb</> G7` | chords: root, then shape |
| `C^'` `Gv,` | an octave up or down (the next chords follow from there) |
| `Cv:2` | 2 beats (otherwise the line's `beats=`, 4 to start) |
| `Cv!` | root position, not the smoothest move |
| `Cv LPLP` | neo-Riemannian steps from the triangle before |
| `.` `.:2` | a rest |
| `(Cv A^)*3@+P5` | a phrase 3 times, each a fifth higher (`@-m3`, `@+2`, or lattice steps `@-` `@/` `@\`) |
| `bpm=96 beats=2 style=arp voice=smooth bass=off` | settings from there on |
| `\|` and `# ...` | bar lines and comments, skipped |

Clicking a note on the keyboard with a shape picked plays it and, with Record
on, adds it to the line. The Patterns controls wrap the last chords (or the
selected text) in a shifting repeat; a menu inserts ready-made progressions.

## Voicing and register

Each chord is played in the close or open position nearest the chord before it
(fewest semitones moved, counted both ways), so chords move smoothly; `'` and
`,` move the target an octave, `!` asks for root position. The root is added
an octave below when "root in the bass" is on. Styles: block, arpeggio,
Alberti bass, waltz.

## Melody

X_eTaL picks the key, major or minor, that holds the most of the
progression's notes (`key`; a minor key is scored with both its sevenths, so
the G# of E major marks A minor, and a tie goes to the key of the opening
chord, then the closing one), and for each chord classes the 12 notes
(`fit`): chord tones, scale tones (natural minor in a minor key), and left
out: notes outside the key, notes a semitone above a chord tone, and notes
next to a chord tone the key does not have (G against the G# of E major in A
minor, or F against the F# of a D major in C). The melody grid shows only the notes that fit, two steps a beat. A
seeded generator writes chord tones on the beats and scale steps between,
following a contour (arch, rising, falling, level) and ending on the home
chord.

## Reading (the pretty-printer)

The Reading panel shows the line in conventional notation: chord symbols,
Roman numerals in the key, or full names, or literate: each line of the text
as typed beside what it plays (symbols, numerals, voiced notes).

## Keeping it

"Copy link" puts the line, melody and settings in the URL. "Show the seq
commands" prints complete music-pipe-rs commands (`seq | viz | to-midi`, then
FluidSynth) that make the MIDI file and the WAV.

## Next

Melody lines in the notation itself; more shapes (dyads, shells, ninths);
modes for the melody notes; voice-leading paths drawn on the
lattice; the parser and voicing moved into X_eTaL with the rest of the theory.
