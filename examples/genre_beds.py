"""Classical, jazz and new-age slide beds for examples/video-beds.py.

Each clip is 30 s: six 5-second cells with a lull before every 5-s mark. A clip
is data: per cell a melody, its chords, the lead instruments and the names of
the accompaniment layers; mk() assembles the cells. Loaded by video-beds.py
(which sets `vb` to itself); build with

    .venv/bin/python examples/video-beds.py canon swing stillwater ...
"""
vb = None        # the video-beds module, set by clips()

TRADITIONAL = "written out by hand"


def src(title, composer="original (this repo)", year="2026"):
    return dict(title=title, composer=composer, year=year, source=TRADITIONAL)


# -- accompaniment layers: f(chords, unit, beats) -> events -----------------
def P(pattern, base, v=50, accent=4):
    return lambda ch, u, nb: vb.comp(ch, u, pattern, base, v, accent=accent)


def PAD(lo, hi, n, v):
    return lambda ch, u, nb: vb.pad(ch, u, lo, hi, n, v)


def DR(*parts, v=50):
    return lambda ch, u, nb: vb.drums(nb, parts, v)


def KEYS(hits, bar, v=48, lo=52, hi=71):
    """Rootless jazz voicings (3rd, 7th and a colour note) at `hits` = (beat, length) of each `bar`."""
    def f(ch, u, nb):
        ev, prev, t0 = [], None, 0
        while t0 < nb:
            for h, d in hits:
                t = t0 + h
                if t < nb:
                    c = vb.gm.chord(ch[min(len(ch) - 1, int(t / u))])
                    up = [(p - c["root"]) % 12 for p in c["pcs"]]
                    third = next(x for x in up if x in (3, 4, 5))
                    sev = next((x for x in up if x in (9, 10, 11)), 7)
                    fifth = next((x for x in up if x in (6, 7, 8)), 7)
                    prev = vb.gm.voice([(c["root"] + x) % 12 for x in (third, sev, fifth)], lo, hi, 3, prev)
                    ev.append((vb.b(t), vb.b(min(d, nb - t)), prev, v))
            t0 += bar
        return ev
    return f


def WALK(v=66, lo=33):
    """Walking bass: root, chord tones, then a half-step approach to the next root."""
    def f(ch, u, nb):
        ev = []
        for i, s in enumerate(ch):
            c, nx = vb.gm.chord(s), vb.gm.chord(ch[(i + 1) % len(ch)])
            r = lo + (c["root"] - lo) % 12
            iv = [0] + sorted((p - c["root"]) % 12 for p in c["pcs"])[1:3]
            n = lo + (nx["root"] - lo) % 12
            line = [r + x for x in iv][:max(1, int(u) - 1)]
            if u >= 2:
                line.append(n + 1 if n < line[-1] else n - 1)
            for k, m in enumerate(line):
                ev.append((vb.b(i * u + k), vb.b(0.92), [m], v + (4 if k == 0 else 0)))
        return ev
    return f


def swung(ev):
    """Swing eighths: the second half of each beat starts at 2/3."""
    def w(t):
        q, f = divmod(t, 480)
        return q * 480 + round(f * 4 / 3 if f <= 240 else 320 + (f - 240) * 2 / 3)
    return [(w(t), max(40, w(t + d) - w(t)), n, v) for t, d, n, v in ev]


def mk(id, title, style, bpm, beats, lull, source, desc, instruments, inst, layers, cells, end, swing=False):
    """cells: (label, melody, chords, leads, layers). The chords share the cell
    equally (the last cell: the `end["at"]` beats before the final chord).
    leads: 'fl vn:-12:-20' = instrument[:transpose[:velocity change]]."""
    sw = swung if swing else (lambda e: e)
    out = []
    for i, (label, mel, chords, leads, names) in enumerate(cells):
        final = i == len(cells) - 1
        nb = end["at"] if final else beats
        ch = chords.split()
        u, m, parts = nb / len(ch), vb.notes(mel, 0, 80), {}
        total = sum(float(x.split("/")[1]) for x in mel.split())
        assert abs(total - nb) < 0.01, f"{id} cell {i}: melody is {total} beats, not {nb}"

        def add(k, ev):
            parts.setdefault(k, []).extend(sw(ev))
        for name in names.split():
            k, f = layers[name]
            add(k, f(ch, u, nb))
        tail = [(vb.b(nb), vb.b(beats - nb), [end["lead"]], 76)] if final else []
        for spec in leads.split():
            k, *x = spec.split(":")
            s, dv = (list(map(int, x)) + [0, 0])[:2]
            add(k, vb.vel(vb.tr(m + tail, s), dv))
        if final:
            for k, lo, hi, n, v in end["ring"]:
                add(k, vb.ring(end["chord"], nb, beats, lo, hi, n, v))
            k, note, v = end["bass"]
            add(k, vb.hit(note, nb, v, beats - nb))
        role = "motif" if i == 0 else "denouement" if final else "bridge"
        out.append(vb.cell(role, label, ch, u, m, **parts))
    lead_parts = {s.split(":")[0] for c in cells for s in c[3].split()}
    pads = {k for k, _ in layers.values() if k in ("st", "pd", "ch")}
    return dict(id=id, title=title, bpm=bpm, bpc=beats / 4, source=source, lull=lull, lull_target=-13.0, hold=tuple(lead_parts | pads),
                style=style, instruments=instruments, desc=desc, inst=inst, cells=out)


# --------------------------------------------------------------------------
# classical
# --------------------------------------------------------------------------
def canon():
    return mk("canon-garden", "Canon Garden", "Classical / baroque", 96, 8, 1,
        src("Canon in D", "Johann Pachelbel", "c. 1690"), "Pachelbel's Canon, its bass and four of its variations.",
        "Violin, oboe, flute, cello, harp, strings",
        dict(vn=(0, 40), ob=(1, 68), fl=(2, 73), ce=(3, 42), hp=(4, 46), st=(5, 49)),
        dict(bass=("ce", P("r-------", 38, 60)), arp=("hp", P("1.2.3.4.", 50, 46)), arp2=("hp", P("4.3.2.1.", 50, 44)),
             pad=("st", PAD(55, 72, 3, 38))),
        [("The slow descending theme on violin over cello and harp", "F#5/2 E5/2 D5/2 C#5/2", "D A Bm F#m", "vn", "bass arp"),
         ("Theme continues on oboe in quarter notes", "B4/1 D5/1 A4/1 F#4/1 B4/1 G4/1 C#5/2", "G D G A", "ob", "bass arp pad"),
         ("The famous running variation on violin", "A5/.5 F#5/.25 G5/.25 A5/.5 F#5/.25 G5/.25 A5/.25 A4/.25 B4/.25 C#5/.25 D5/.25 E5/.25 F#5/.25 G5/.25 "
          "F#5/.5 D5/.25 E5/.25 F#5/.5 F#4/.25 G4/.25 A4/.25 B4/.25 G4/.25 F#4/1.25", "D A Bm F#m", "vn", "bass pad"),
         ("The running variation, second half, flute and violin", "G4/.5 B4/.25 A4/.25 G4/.5 F#4/.25 E4/.25 F#4/.25 E4/.25 D4/.25 E4/.25 F#4/.25 G4/.25 A4/.25 B4/.25 "
          "G4/.5 B4/.25 A4/.25 B4/.5 C#5/.25 D5/.25 A4/.25 B4/.25 D5/.25 C#5/1.25", "G D G A", "vn fl:12:-20", "bass pad arp"),
         ("Broken chords on oboe, harp falling", "D5/.5 F#5/.5 A5/.5 F#5/.5 E5/.5 C#5/.5 A4/.5 C#5/.5 D5/.5 B4/.5 F#4/.5 B4/.5 C#5/.5 A4/.5 F#4/1", "D A Bm F#m", "ob", "bass arp2 pad"),
         ("Closing cadence, D major rings out", "B4/1 A4/1 B4/.5 D5/.5 C#5/1", "G D G A", "vn fl:12:-24", "bass arp")],
        dict(at=4, chord="D", lead=74, ring=[("st", 55, 74, 4, 46), ("hp", 50, 69, 4, 48)], bass=("ce", 38, 62)))


def largo():
    return mk("largo-home", "Largo Home", "Classical / romantic", 96, 8, 1,
        src("Symphony No. 9 'From the New World', Largo", "Antonin Dvorak", "1893"), "The Largo theme, warm and unhurried.",
        "English horn, clarinet, cello, French horn, strings, harp",
        dict(eh=(0, 69), cl=(1, 71), ce=(2, 42), hn=(3, 60), st=(4, 49), hp=(5, 46), bs=(6, 43)),
        dict(pad=("st", PAD(50, 69, 3, 44)), bass=("bs", P("r-------", 38, 54)), arp=("hp", P("1...2...3...2...", 50, 42))),
        [("The Largo theme on English horn over soft strings", "F#4/.75 A4/.25 A4/1 F#4/.75 E4/.25 D4/1 E4/.75 F#4/.25 A4/.75 F#4/.25 E4/2", "D Bm D A", "eh", "pad bass"),
         ("Answer: the phrase closes, English horn and clarinet", "F#4/.75 A4/.25 A4/1 F#4/.75 E4/.25 D4/1 E4/.75 F#4/.25 E4/.75 D4/.25 D4/2", "D G A D", "eh cl:0:-22", "pad bass arp"),
         ("Middle phrase on clarinet, harp", "B4/.75 D5/.25 D5/1 C#5/.5 A4/.5 B4/1 B4/.75 D5/.25 C#5/.5 A4/.5 B4/2", "G A G Bm", "cl", "pad arp bass"),
         ("The middle phrase falls back, French horn", "D5/.75 C#5/.25 B4/1 A4/.5 F#4/.5 B4/1 A4/.75 B4/.25 A4/.5 F#4/.5 E4/2", "Bm D D A", "hn:-12", "pad bass arp"),
         ("Shadow: the theme in B minor on cello", "D4/.75 F#4/.25 F#4/1 D4/.75 C#4/.25 B3/1 C#4/.75 D4/.25 F#4/.75 D4/.25 C#4/2", "Bm G F#m F#m", "ce", "pad bass"),
         ("Theme's head, then home to D", "F#4/.75 A4/.25 A4/1 E4/.75 F#4/.25 E4/1", "D A", "eh hn:-12:-20", "pad bass")],
        dict(at=4, chord="D", lead=62, ring=[("st", 50, 72, 4, 50), ("hp", 50, 69, 4, 42)], bass=("bs", 38, 58)))


def spring():
    rep = lambda n, k=4: f"{n}/.25 " * k
    return mk("spring-court", "Spring Court", "Classical / baroque", 96, 8, 1,
        src("The Four Seasons: Spring, I", "Antonio Vivaldi", "1725"), "Vivaldi's Spring: ritornello, birdsong, murmuring stream, storm.",
        "Violins, flute, oboe, cello, harpsichord, strings",
        dict(vn=(0, 48), fl=(1, 73), ob=(2, 68), ce=(3, 42), hc=(4, 6), st=(5, 49)),
        dict(hc=("hc", P("1.234.2.", 50, 46)), bass=("ce", P("r.r.r.r.", 38, 58)), held=("ce", P("r-------", 38, 54)), pad=("st", PAD(55, 72, 3, 34))),
        [("The ritornello on violins with harpsichord", "F#5/.5 F#5/.5 F#5/.5 E5/.25 D5/.25 A5/1.5 A5/.25 G5/.25 F#5/.5 F#5/.5 F#5/.5 E5/.25 D5/.25 A5/2", "D D D D", "vn", "hc bass"),
         ("Second phrase, violins and oboe", "F#5/.5 G5/.25 A5/.25 G5/.5 F#5/.5 E5/.5 C#5/.5 A4/1 A5/.5 G5/.25 F#5/.25 G5/.5 A5/.5 B5/.5 A5/1.5", "D A G D", "vn ob:0:-14", "hc bass pad"),
         ("Birdsong: flute trills, the bass rests", "A5/.25 B5/.25 A5/.25 B5/.25 A5/.5 F#5/.5 D6/.25 C#6/.25 D6/.25 C#6/.25 D6/.5 A5/.5 F#5/.25 G5/.25 F#5/.25 G5/.25 F#5/.5 D5/.5 E5/.5 C#5/1.5", "D D D A", "fl", "hc pad"),
         ("The murmuring stream: violin sixteenths", "D5/.25 B4/.25 " * 8 + "D5/.25 A4/.25 " * 4 + "C#5/.25 A4/.25 " * 4, "G G D A", "vn:0:-10", "held pad"),
         ("Storm: repeated notes in B minor", rep("B4") + rep("D5") + rep("E5") + rep("G5") + rep("F#5") + "E5/.25 D5/.25 C#5/.25 A#4/.25 B4/2", "Bm Em F#7 Bm", "vn", "bass hc"),
         ("The ritornello's head and a D major close", "F#5/.5 F#5/.5 F#5/.5 E5/.25 D5/.25 E5/1 C#5/1", "D A", "vn ob:0:-14", "hc bass")],
        dict(at=4, chord="D", lead=74, ring=[("st", 55, 74, 4, 50), ("hc", 50, 69, 4, 52)], bass=("ce", 38, 64)))


def jesu():
    t = lambda s: " ".join(f"{x}/.33333333" for x in s.split()) + " "
    return mk("jesu-joy", "Joy in Triplets", "Classical / baroque", 108, 9, 1,
        src("Jesu, Joy of Man's Desiring (BWV 147)", "J. S. Bach", "1723"), "Bach's flowing triplets, then the chorale above them.",
        "Piano, flute, oboe, strings, cello, harp",
        dict(pn=(0, 0), fl=(1, 73), ob=(2, 68), st=(3, 49), ce=(4, 42), hp=(5, 46)),
        dict(bass=("ce", P("r---", 43, 56)), pad=("st", PAD(55, 72, 3, 34)), harp=("hp", P("1.3.", 55, 44))),
        [("The triplet melody on piano over cello", t("R G4 A4 B4 D5 C5 C5 E5 D5 D5 G5 F#5 G5 D5 B4 G4 A4 B4 C5 D5 E5 D5 C5 B4 A4 B4 G4"), "G G C G Em Em C G Em", "pn", "bass"),
         ("The melody goes on, flute joins", t("F#4 G4 A4 D4 F#4 A4 C5 B4 A4 B4 G4 A4 B4 D5 C5 C5 E5 D5 D5 G5 F#5 G5 D5 B4 G4 A4 B4"), "D D D G G C G Em G", "pn fl:12:-22", "bass pad"),
         ("The phrase falls to its cadence in G", t("E4 D5 C5 B4 A4 G4 D4 G4 F#4 G4 B4 D5 G5 D5 B4 E5 C5 A4 A4 F#4 D4") + "G4/2", "C G D G G Am D G G", "pn", "bass pad"),
         ("The chorale on oboe over harp", "B4/2 C5/1 D5/3 C5/1 B4/2", "G G Am G G Em Am G G", "ob", "bass pad harp"),
         ("The chorale's answer on flute and oboe", "A4/3 B4/3 C5/1 A4/2", "D D D Em Em Em Am D D", "ob fl:12:-18", "bass pad harp"),
         ("A last turn of triplets, G major rings", t("G4 B4 D5 E5 C5 A4 B4 G4 D4 C5 A4 F#4"), "G Am G D", "pn fl:12:-22", "bass pad")],
        dict(at=4, chord="G", lead=67, ring=[("st", 55, 74, 4, 44), ("hp", 55, 74, 4, 46)], bass=("ce", 43, 58)))


def gymnopedie():
    A, B = "R/1 F#5/1 A5/1 G5/1 F#5/1 C#5/1", "B4/1 C#5/1 D5/1 A4/3"
    return mk("slow-satie", "Slow Satie", "Classical / impressionist", 72, 6, .75,
        src("Gymnopedie No. 1 (after)", "Erik Satie", "1888"), "Satie's first Gymnopedie with a middle section of our own.",
        "Piano, flute, strings, harp, double bass",
        dict(pn=(0, 0), lh=(1, 0), fl=(2, 73), st=(3, 49), hp=(4, 46), bs=(5, 32)),
        dict(bass=("bs", P("r-----------", 38, 56)), ch=("lh", P("....c-------", 54, 44, 0)), hch=("hp", P("....1.2.3.4.", 55, 42)), pad=("st", PAD(55, 72, 3, 30))),
        [("The melody on piano", A, "Gmaj7 Dmaj7", "pn", "bass ch"),
         ("Its answer on piano", B, "Gmaj7 Dmaj7", "pn", "bass ch pad"),
         ("The melody on flute over harp", A, "Gmaj7 Dmaj7", "fl", "bass hch pad"),
         ("The answer on flute, over a darker E minor", B, "Em7 Dmaj7", "fl", "bass hch pad"),
         ("Shadow: a dorian phrase on piano and flute", "D5/1 E5/1 F5/1 E5/1 C5/2", "Dm7 Am7", "pn fl:0:-16", "bass ch pad"),
         ("A rising step, then Dmaj7 rings", "B4/1 C#5/1 E5/1", "A", "pn", "bass ch")],
        dict(at=3, chord="Dmaj7", lead=74, ring=[("st", 55, 73, 4, 36), ("lh", 50, 69, 4, 50)], bass=("bs", 38, 58)))


def morning():
    A = "A5/.5 F#5/.5 E5/.5 D5/.5 E5/.5 F#5/.5 A5/.5 F#5/.5 E5/.5 D5/.5 E5/.25 F#5/.25 E5/.25 F#5/.25"
    B = "A5/.5 F#5/.5 A5/.5 B5/.5 F#5/.5 B5/.5 A5/.5 F#5/.5 E5/.5 D5/1.5"
    up = lambda s, k: " ".join(f"{vb.gm.nn(vb.midi(x.split('/')[0]) + k)}/{x.split('/')[1]}" for x in s.split())
    return mk("first-light", "First Light", "Classical / romantic", 72, 6, .75,
        src("Peer Gynt: Morning Mood", "Edvard Grieg", "1875"), "Grieg's Morning Mood passed between flute, oboe and strings.",
        "Flute, oboe, violins, horn, harp, strings, cello",
        dict(fl=(0, 73), ob=(1, 68), vn=(2, 48), hn=(3, 60), hp=(4, 46), st=(5, 49), ce=(6, 42)),
        dict(pad=("st", PAD(50, 69, 3, 40)), harp=("hp", P("1.2.3.4.3.2.", 50, 44)), bass=("ce", P("r-----------", 38, 54))),
        [("The dawn melody on flute over held strings", A, "D Bm", "fl", "pad"),
         ("It opens out on oboe, harp joins", B, "Bm D", "ob", "pad harp bass"),
         ("The sun moves up a third: flute in F", up(A, 3), "F Dm", "fl", "pad harp"),
         ("The answer in F on oboe and horn", up(B, 3), "Dm F", "ob hn:-12:-18", "pad harp bass"),
         ("Full daylight: violins in G, horn below", up(A, -7), "G Em", "vn hn:-12:-18 fl:12:-20", "pad harp bass"),
         ("The melody once more, resting on D", "A5/.5 F#5/.5 E5/.5 D5/.5 E5/.5 F#5/.5", "D A", "fl", "pad bass")],
        dict(at=3, chord="D", lead=81, ring=[("st", 50, 72, 4, 46), ("hp", 50, 69, 4, 48)], bass=("ce", 38, 58)))


# --------------------------------------------------------------------------
# jazz (original tunes; drums on the GM brush kit, program 40)
# --------------------------------------------------------------------------
RIDE, KICK, PHAT, SIDE, SNARE, SHAKER, HAT = 51, 36, 44, 37, 38, 70, 42


def swing():
    dr = DR((RIDE, "x...x.g.x...x.g."), (PHAT, "....x.......x..."), v=48)
    soft = DR((RIDE, "x...x.g.x...x.g."), v=44)
    return mk("blue-lamp", "Blue Lamp", "Jazz / medium swing", 144, 12, 2, src("Blue Lamp"),
        "A relaxed swing quartet in F over ii-V changes.", "Vibraphone, piano, jazz guitar, upright bass, brushes",
        dict(vb=(0, 11), pn=(1, 0), gt=(2, 26), ep=(3, 0), bs=(4, 32), dr=(9, 40)),
        dict(keys=("ep", KEYS([(0, .5), (1.5, 1)], 4, 46)), keys2=("ep", KEYS([(1, .5), (2.5, 1)], 4, 44)),
             walk=("bs", WALK()), dr=("dr", dr), soft=("dr", soft)),
        [("Theme on vibraphone, walking bass, brushes", "D5/.5 F5/.5 A5/1 G5/.5 F5/1.5 E5/.5 G5/.5 Bb4/.5 D5/.5 C5/1 Bb4/.5 C5/.5 A4/1 R/.5 C5/2.5", "Gm7 C7 Fmaj7", "vb", "keys walk dr"),
         ("Answer on jazz guitar", "E5/.5 G5/.5 E5/.5 C5/1.5 A4/1 F#4/.5 A4/.5 C5/.5 Eb5/1.5 D5/1 Bb4/1 R/.5 D5/2.5", "Am7 D7 Gm7", "gt", "keys2 walk dr"),
         ("Bridge on piano, a backdoor turn", "F5/1.5 D5/.5 A5/1 F5/1 G5/1.5 Eb5/.5 Db5/1 Bb4/1 C5/.5 E5/.5 R/.5 G5/2.5", "Bbmaj7 Eb7 Am7", "pn", "walk dr"),
         ("Guitar and vibraphone together, lighter ride", "A4/.5 D5/.5 F5/.5 A5/.5 F5/1 D5/1 B4/.5 D5/.5 F5/1 E5/.5 D5/1.5 E5/1 R/.5 Bb4/2.5", "Dm7 G7 C7", "gt vb:0:-16", "keys walk soft"),
         ("Piano chorus, high", "Bb5/1 A5/.5 G5/.5 F5/.5 D5/1.5 E5/.5 F5/.5 G5/.5 Bb5/1.5 A5/1 G5/.5 E5/.5 C5/.5 E5/2.5", "Gm7 C7 Am7", "pn", "keys2 walk dr"),
         ("Turnaround to F major seventh", "D5/.5 F5/.5 A5/.5 F5/1.5 E5/.5 G5/.5 Bb4/.5 D5/1.5", "Gm7 C7", "vb", "keys walk dr")],
        dict(at=6, chord="Fmaj7", lead=72, ring=[("ep", 53, 72, 4, 52)], bass=("bs", 41, 70)), swing=True)


def bossa():
    dr = DR((SIDE, "x.....x.....x..."), (SHAKER, "x.g.x.g.x.g.x.g."), (KICK, "x.....g.x.....g."), v=44)
    soft = DR((SHAKER, "x.g.x.g.x.g.x.g."), v=40)
    return mk("harbor-bossa", "Harbor Bossa", "Jazz / bossa nova", 144, 12, 2, src("Harbor Bossa"),
        "A light bossa nova in G.", "Flute, nylon guitar, piano, muted trumpet, upright bass, side stick and shaker",
        dict(fl=(0, 73), gt=(1, 24), pn=(2, 0), mt=(3, 59), bs=(4, 32), st=(5, 49), dr=(9, None)),
        dict(gt=("gt", KEYS([(0, 1), (1.5, .5), (2.5, 1)], 4, 50)), bass=("bs", P("r.....f-f.....r-", 38, 62)), dr=("dr", dr), soft=("dr", soft), pad=("st", PAD(55, 72, 3, 28))),
        [("Theme on flute over nylon guitar", "E5/1.5 C5/.5 B4/.5 A4/1.5 F#4/1.5 A4/.5 C5/1 E5/1 D5/.5 B4/3.5", "Am7 D7 Gmaj7", "fl", "gt bass dr"),
         ("Answer on flute, strings behind", "G5/1.5 E5/.5 D5/.5 B4/1.5 C5/1.5 E5/.5 A5/1 G5/1 F#5/.5 D#5/3.5", "Cmaj7 F#m7b5 B7", "fl", "gt bass dr pad"),
         ("Piano takes the tune", "G4/1.5 B4/.5 D5/.5 E5/1.5 C#5/1.5 E5/.5 G5/1 F#5/.5 E5/.5 F#5/.5 A4/3.5", "Em7 A7 Dmaj7", "pn", "gt bass dr"),
         ("Muted trumpet, shaker only", "B4/1.5 D5/.5 F#5/.5 A5/1.5 G#5/1.5 E5/.5 D5/1 B4/1 C5/.5 E5/3.5", "Gmaj7 E7 Am7", "mt", "gt bass soft pad"),
         ("A minor-fourth turn on flute and piano", "Eb5/1.5 D5/.5 C5/.5 G4/1.5 A4/1.5 C5/.5 Eb5/1 F5/1 F#5/.5 D5/3.5", "Cm7 F7 Bm7", "fl pn:-12:-12", "gt bass dr"),
         ("Last ii-V, then G major seventh", "C5/.5 E5/.5 G5/.5 E5/1.5 F#5/.5 E5/.5 C5/.5 A4/1.5", "Am7 D7", "fl", "gt bass dr")],
        dict(at=6, chord="Gmaj7", lead=71, ring=[("gt", 50, 69, 4, 54), ("st", 55, 72, 3, 32)], bass=("bs", 43, 66)))


def waltz():
    dr = DR((RIDE, "x...x.g.x..."), (PHAT, "....x......."), v=46)
    return mk("window-waltz", "Window Waltz", "Jazz / waltz", 144, 12, 1.5, src("Window Waltz"),
        "A piano-trio jazz waltz in G.", "Piano, clarinet, vibraphone, strings, upright bass, brushes",
        dict(pn=(0, 0), cl=(1, 71), vb=(2, 11), lh=(3, 0), st=(4, 49), bs=(5, 32), dr=(9, 40)),
        dict(keys=("lh", KEYS([(1, .5), (2.5, .5)], 3, 46)), walk=("bs", WALK(64)), one=("bs", P("r-------f---", 38, 62)), dr=("dr", dr), pad=("st", PAD(55, 72, 3, 30))),
        [("Theme on piano", "B4/1 D5/1 F#5/1 E5/2 B4/1 C5/1 E5/1 G5/1 F#5/3", "Gmaj7 Em7 Am7 D7", "pn", "keys one dr"),
         ("Answer on clarinet, walking", "F#5/1.5 D5/.5 A4/1 G#4/1 B4/1 D5/1 E5/1.5 C5/.5 A4/1 C5/3", "Bm7 E7 Am7 D7", "cl", "keys walk dr"),
         ("Lift to C on vibraphone with strings", "D5/2 B4/1 F5/2 D5/1 E5/1 G5/1 B5/1 A5/3", "Gmaj7 G7 Cmaj7 Cm6", "vb", "keys one dr pad"),
         ("Piano over a circle of fifths", "D5/1 F#5/1 A5/1 G5/1.5 E5/.5 B4/1 C#5/1 E5/1 G5/1 F#5/3", "Bm7 Em7 A7 D7", "pn", "keys walk dr"),
         ("A detour to E-flat on clarinet, no drums", "G5/1.5 F5/.5 D5/1 Eb5/2 C5/1 E5/1 D5/1 C5/1 A4/3", "Ebmaj7 Abmaj7 Am7 D7", "cl", "keys one pad"),
         ("Last turn, G major seventh", "C5/1 E5/1 G5/1 F#5/1 D5/1 C5/1", "Am7 D7", "pn vb:0:-16", "keys one dr")],
        dict(at=6, chord="Gmaj7", lead=71, ring=[("lh", 54, 72, 4, 50), ("st", 55, 74, 3, 32)], bass=("bs", 43, 66)), swing=True)


def noir():
    dr = DR((RIDE, "x...g...x...g..."), (SNARE, "....g.......g..."), v=40)
    return mk("rain-on-neon", "Rain on Neon", "Jazz / late-night ballad", 96, 8, 1, src("Rain on Neon"),
        "A slow late-night ballad in D minor.", "Tenor sax, muted trumpet, electric piano, vibraphone, strings, upright bass, brushes",
        dict(sx=(0, 66), mt=(1, 59), vb=(2, 11), ep=(3, 4), st=(4, 49), bs=(5, 32), dr=(9, 40)),
        dict(keys=("ep", KEYS([(0, 2.5), (2.5, 1.5)], 4, 44)), bass=("bs", P("r-----r-f-------", 33, 60)), dr=("dr", dr), pad=("st", PAD(53, 70, 3, 28))),
        [("Theme on tenor sax over electric piano", "A4/1.5 D5/.5 F5/2 E5/.5 D5/.5 A4/3", "Dm7 Bbmaj7", "sx", "keys bass dr"),
         ("A question on muted trumpet", "G4/.5 Bb4/.5 D5/1 E5/2 C#5/.5 E5/.5 G5/3", "Em7b5 A7", "mt", "keys bass dr"),
         ("Vibraphone drifts down, strings", "F5/1.5 D5/.5 Bb4/1 A4/.5 Bb4/.5 E5/1 D5/.5 C5/2.5", "Gm7 C7", "vb", "keys bass dr pad"),
         ("Brighter: tenor sax in F", "A4/.5 C5/.5 E5/1 A5/2 G5/.5 F5/.5 D5/3", "Fmaj7 Bbmaj7", "sx", "keys bass dr pad"),
         ("Back toward D minor, trumpet alone", "Bb4/.5 D5/.5 G5/1.5 F5/.5 D5/1 C#5/1 Bb4/.5 A4/2.5", "Gm7 A7", "mt", "keys bass"),
         ("Cadence on D minor seventh", "D5/.5 E5/.5 G5/1 C#5/.5 E5/.5 Bb4/1", "Em7b5 A7", "sx", "keys bass dr")],
        dict(at=4, chord="Dm7", lead=69, ring=[("ep", 53, 72, 4, 50), ("st", 53, 72, 3, 30)], bass=("bs", 38, 64)))


def five():
    v5 = "Em7 Em7 Em7 Bm7 Bm7 "
    dr = DR((RIDE, "x...x.g.x...x...x.g."), (PHAT, "....x.......x......."), (SIDE, "............x......."), v=46)
    return mk("odd-hours", "Odd Hours", "Jazz / cool, in five", 120, 10, 1.5, src("Odd Hours"),
        "An original cool-jazz tune in 5/4, E minor.", "Alto sax, piano, vibraphone, upright bass, brushes",
        dict(sx=(0, 65), pn=(1, 0), vb=(2, 11), lh=(3, 0), bs=(4, 32), dr=(9, 40)),
        dict(keys=("lh", KEYS([(0, .5), (1.5, .5), (3, 1.5)], 5, 46)), bass=("bs", P("r.....r.f...r...f...", 38, 62)), dr=("dr", dr)),
        [("Theme on alto sax over the vamp", "B4/1 E5/.5 G5/.5 A5/1 F#5/1 D5/1 E5/1.5 D5/.5 B4/1 A4/.5 B4/1.5", v5 * 2, "sx", "keys bass dr"),
         ("Answer on alto sax and vibraphone", "G5/1 F#5/.5 E5/.5 B4/1 D5/2 E5/.5 F#5/.5 G5/1 E5/1 F#5/2", v5 * 2, "sx vb:0:-14", "keys bass dr"),
         ("Bridge in C on vibraphone", "E5/1 G5/.5 B5/.5 G5/1 A5/1 E5/1 G5/1.5 E5/.5 B4/1 C5/2", "Cmaj7 Cmaj7 Cmaj7 Am7 Am7 " * 2, "vb", "keys bass dr"),
         ("The bridge turns to B7 on piano", "C5/1 E5/.5 G5/.5 E5/1 D#5/1 F#5/1 A5/1.5 G5/.5 E5/1 D#5/2", "Am7 Am7 Am7 B7 B7 " * 2, "pn", "keys bass"),
         ("Piano solo over the vamp", "E5/.5 G5/.5 B5/1 A5/.5 G5/.5 F#5/1 D5/1 B5/1 A5/.5 G5/.5 E5/1 D5/.5 B4/1.5", v5 * 2, "pn", "bass dr"),
         ("One bar of the theme, E minor rings", "B4/1 E5/.5 G5/.5 A5/1 F#5/1 D5/1", v5, "sx", "keys bass dr")],
        dict(at=5, chord="Em7", lead=76, ring=[("lh", 52, 71, 4, 50), ("vb", 55, 74, 3, 48)], bass=("bs", 40, 68)), swing=True)


# --------------------------------------------------------------------------
# new age (original)
# --------------------------------------------------------------------------
def stillwater():
    return mk("still-water", "Still Water", "New age / piano", 96, 8, 1, src("Still Water"),
        "Flowing solo piano with warm pads, in D.", "Piano, cello, warm pad, harp",
        dict(pn=(0, 0), lh=(1, 0), ce=(2, 42), pd=(3, 89), hp=(4, 46), bs=(5, 43)),
        dict(arp=("lh", P("1.2.3.4.5.4.3.2.", 38, 46)), harp=("hp", P("1...3...4...3...", 55, 38)), pad=("pd", PAD(50, 69, 3, 40)), bass=("bs", P("r---------------", 38, 46))),
        [("Theme on piano over slow arpeggios", "F#5/1.5 E5/.5 A4/2 D5/1 C#5/.5 F#4/2.5", "Dadd9 Bm7", "pn", "arp pad"),
         ("The theme rises to the dominant", "B4/1 D5/1 F#5/2 E5/1 C#5/3", "Gmaj7 A", "pn", "arp pad bass"),
         ("Cello sings, piano beneath", "G5/1.5 F#5/.5 E5/1 B4/1 D5/1 B4/3", "Em7 Gmaj7", "ce:-12", "arp pad"),
         ("Piano and harp, brighter", "D5/1 F#5/1 A5/2 E5/1.5 C#5/2.5", "Bm7 A", "pn", "arp harp pad bass"),
         ("High piano, arpeggios rest", "B5/1.5 A5/.5 F#5/2 G5/1 E5/3", "Gmaj7 Em7", "pn ce:-24:-18", "harp pad bass"),
         ("Home to D", "D5/1 B4/1 C#5/1 E5/1", "G A", "pn", "pad bass")],
        dict(at=4, chord="Dadd9", lead=78, ring=[("pd", 50, 72, 4, 44), ("lh", 50, 69, 4, 50)], bass=("bs", 38, 54)))


def harp():
    return mk("morning-harp", "Morning Harp", "New age / celtic", 72, 6, .75, src("Morning Harp"),
        "Harp and pan flute in a gentle six-eight, in G.", "Pan flute, violin, harp, warm pad, cello, choir",
        dict(pf=(0, 75), vn=(1, 40), hp=(2, 46), pd=(3, 89), ce=(4, 42), ch=(5, 52)),
        dict(harp=("hp", P("1.2.3.4.5.3.", 50, 50)), harp2=("hp", P("5.4.3.2.3.4.", 50, 46)), pad=("pd", PAD(50, 69, 3, 40)), bass=("ce", P("r-----------", 38, 50)), choir=("ch", PAD(55, 72, 3, 34))),
        [("Theme on pan flute over harp", "D5/1.5 B4/.5 A4/.5 G4/.5 B4/1 D5/.5 E5/1.5", "G Em", "pf", "harp pad"),
         ("Answer on pan flute, cello below", "E5/1 G5/.5 E5/1 C5/.5 D5/1 A4/2", "C D", "pf", "harp pad bass"),
         ("Violin in E minor, harp falling", "G5/1.5 F#5/.5 E5/1 C5/1 D5/.5 E5/1.5", "Em C", "vn", "harp2 pad"),
         ("Violin and flute climb, choir", "C5/.5 D5/.5 E5/.5 A5/1.5 F#5/1 D5/2", "Am7 D", "vn pf:0:-16", "harp choir bass"),
         ("Floating: flute over choir", "B4/.5 E5/.5 G5/2 F#5/1 D5/2", "Cmaj7 Bm7", "pf", "harp2 choir bass"),
         ("Home to G", "E5/.5 D5/.5 C5/.5 A4/.5 B4/.5 F#4/.5", "C D", "pf", "harp pad bass")],
        dict(at=3, chord="Gadd9", lead=67, ring=[("pd", 50, 72, 4, 46), ("hp", 55, 74, 4, 50)], bass=("ce", 43, 54)))


def aurora():
    return mk("aurora", "Aurora", "New age / ambient", 96, 8, 1, src("Aurora"),
        "Slow bells and choir over drifting pads, A minor to C.", "Crystal bells, celesta, shakuhachi, choir, new-age pad, warm pad, low strings",
        dict(cr=(0, 98), cs=(1, 8), sh=(2, 77), ch=(3, 52), pd=(4, 89), st=(5, 88), bs=(6, 43)),
        dict(pad=("pd", PAD(48, 67, 3, 48)), choir=("ch", PAD(55, 72, 3, 38)), glow=("st", PAD(60, 76, 3, 34)), bass=("bs", P("r---------------", 36, 50)), dots=("cs", P("1...3.....4.2...", 67, 36))),
        [("Crystal bells over a warm pad", "E5/2 C5/1 B4/1 A4/1 E5/3", "Am Fmaj7", "cr", "pad bass"),
         ("Opens to C, choir enters", "G5/2 E5/2 D5/1 B4/3", "C G", "cr", "pad bass choir"),
         ("Shakuhachi over celesta drops", "F5/2 A5/2 G5/1 E5/3", "Dm7 Fmaj7", "sh", "pad dots bass"),
         ("Bells high above the choir", "C6/2 A5/1 E5/1 G5/1 B4/3", "Am Em7", "cr", "choir glow bass"),
         ("The sky brightens: shakuhachi and bells", "A4/1 C5/1 E5/2 D5/1 G5/3", "Fmaj7 G", "sh cr:12:-20", "pad glow bass dots"),
         ("Settles on C", "F5/1 A5/1 G5/1 D5/1", "F G", "cr", "pad bass choir")],
        dict(at=4, chord="Cadd9", lead=76, ring=[("pd", 48, 69, 4, 50), ("ch", 55, 72, 3, 38)], bass=("bs", 36, 54)))


def kalimba():
    shk = DR((SHAKER, "x.g.x.g.x.g.x.g."), v=36)
    return mk("kalimba-path", "Kalimba Path", "New age / world", 144, 12, 2, src("Kalimba Path"),
        "A bright kalimba pattern under flute and guitar, in G.", "Kalimba, flute, ocarina, nylon guitar, marimba, warm pad, fretless bass, shaker",
        dict(kb=(0, 108), fl=(1, 73), oc=(2, 79), gt=(3, 24), mb=(4, 12), pd=(5, 89), bs=(6, 35), dr=(9, None)),
        dict(kal=("kb", P("1.3.2.4.3.5.2.4.", 62, 52)), mar=("mb", P("1...2.3...2.3...", 50, 46)), gtr=("gt", P("1.2.3.4.3.2.3.4.", 50, 42)), pad=("pd", PAD(50, 69, 3, 36)),
             bass=("bs", P("r-----------f---", 38, 54)), shk=("dr", shk)),
        [("Kalimba pattern, theme on flute", "B4/1 D5/1 G5/2 E5/1.5 D5/.5 B4/2 A4/1 G4/3", "G Em7 Cadd9", "fl", "kal pad"),
         ("The theme rises, bass and shaker join", "D5/1 G5/1 B5/2 A5/1.5 F#5/.5 D5/2 E5/1 G5/3", "G D Cadd9", "fl", "kal pad bass shk"),
         ("Ocarina in A minor over marimba", "C5/1 E5/1 A5/2 G5/1.5 E5/.5 B4/2 D5/1 A4/3", "Am7 Em7 D", "oc", "mar pad bass"),
         ("Guitar and kalimba, ocarina and flute", "E5/1.5 G5/.5 D5/2 B4/1 D5/1 G5/2 F#5/1 A5/3", "Cadd9 G D", "fl oc:0:-14", "kal gtr bass shk"),
         ("Thinner: guitar and pad, flute high", "B5/1.5 G5/.5 E5/2 D5/1 F#5/1 B4/2 E5/1 D5/3", "Em7 Bm7 Cadd9", "fl", "gtr pad"),
         ("Home to G", "G5/1 E5/1 C5/1 D5/1 F#5/1 A5/1", "C D", "fl", "kal pad bass")],
        dict(at=6, chord="Gadd9", lead=79, ring=[("pd", 50, 72, 4, 42), ("gt", 50, 69, 4, 50)], bass=("bs", 43, 58)))


def clips(module):
    global vb
    vb = module
    return dict(canon=canon, largo=largo, spring=spring, jesu=jesu, gymnopedie=gymnopedie, morning=morning,
                swing=swing, bossa=bossa, waltz=waltz, noir=noir, five=five,
                stillwater=stillwater, harp=harp, aurora=aurora, kalimba=kalimba)
