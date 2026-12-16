"""Holiday slide beds: public-domain Christmas melodies in classical, jazz and
new-age arrangements, for examples/video-beds.py.

Same shape as examples/genre_beds.py (and built with its mk() and layer
helpers): 30 s = six 5-second cells, a lull before every 5-s mark. Every tune
is public domain; the arrangements, chords and connecting phrases are ours.
Build with

    .venv/bin/python examples/video-beds.py silentnight jingle deck merry joy tannenbaum godrest hark bells greensleeves
"""
vb = gb = None   # the video-beds and genre-beds modules, set by clips()

JINGLE = 83      # GS drum kit: jingle bell (sleigh bells)


def LINE(text, s=0, v=50):
    """A fixed figure (an ostinato), repeated to fill the cell, transposed by s."""
    def f(ch, u, nb):
        n = sum(float(x.split("/")[1]) for x in text.split())
        ev = vb.notes(" ".join([text] * (int(nb / n) + 1)), 0, v)
        return [e for e in vb.tr(ev, s) if e[0] < vb.b(nb)]
    return f


def up(mel, k):
    return " ".join(x if x.startswith("R/") else f"{vb.gm.nn(vb.midi(x.split('/')[0]) + k)}/{x.split('/')[1]}" for x in mel.split())


# --------------------------------------------------------------------------
# new age
# --------------------------------------------------------------------------
def silentnight():
    P, PAD = gb.P, gb.PAD
    calm = "A4/2 A4/1 C5/1.5 B4/.5 A4/1 G4/1.5 A4/.5 G4/1 E4/3"
    return gb.mk("silent-snow", "Silent Snow", "Holiday / new-age piano", 144, 12, 2,
        gb.src("Silent Night", "Franz Xaver Gruber", "1818"), "Silent Night on piano, cello and flute over slow arpeggios and choir.",
        "Piano, cello, flute, harp, choir, warm pad, bass",
        dict(pn=(0, 0), lh=(1, 0), ce=(2, 42), fl=(3, 73), hp=(4, 46), ch=(5, 52), pd=(6, 89), bs=(7, 43)),
        dict(arp=("lh", P("1.2.3.4.3.2.", 48, 42)), harp=("hp", P("1.2.3.4.5.3.", 55, 42)), pad=("pd", PAD(50, 67, 3, 38)),
             choir=("ch", PAD(55, 72, 3, 34)), bass=("bs", P("r-----------", 36, 46))),
        [("Silent Night on piano over slow arpeggios", "G4/1.5 A4/.5 G4/1 E4/3 G4/1.5 A4/.5 G4/1 E4/3", "C C C C", "pn:12", "arp pad"),
         ("All is calm, all is bright: bass joins", "D5/2 D5/1 B4/3 C5/2 C5/1 G4/3", "G7 G7 C C", "pn:12", "arp pad bass"),
         ("Round yon virgin: cello over harp", calm, "F F C C", "ce:-12", "harp pad bass"),
         ("Holy infant: flute, choir enters", calm, "Dm7 F C Am7", "fl:12:-6", "harp choir bass"),
         ("Sleep in heavenly peace: piano and cello", "D5/2 D5/1 F5/1.5 D5/.5 B4/1 C5/3 E5/3", "G7 G7 C C", "pn:12 ce:-12:-18", "arp choir bass"),
         ("The last line, C major rings", "C5/1.5 G4/.5 E4/1 G4/1.5 F4/.5 D4/1", "C G7", "pn:12", "arp pad bass")],
        dict(at=6, chord="C", lead=60, ring=[("pd", 50, 69, 4, 42), ("hp", 55, 74, 4, 44)], bass=("bs", 36, 52)))


def tannenbaum():
    P, PAD = gb.P, gb.PAD
    tree = "C4/1 F4/.75 F4/.25 F4/1.5 G4/.5 A4/.75 A4/.25 A4/1"
    return gb.mk("evergreen-box", "Evergreen Music Box", "Holiday / new-age music box", 72, 6, .75,
        gb.src("O Tannenbaum", "German traditional", "18th c."), "O Christmas Tree on celesta, music box and glockenspiel over harp.",
        "Celesta, music box, glockenspiel, harp, choir, warm pad, cello",
        dict(cs=(0, 8), mbx=(1, 10), gl=(2, 9), hp=(3, 46), ch=(4, 52), pd=(5, 89), bs=(6, 42)),
        dict(harp=("hp", P("1.2.3.4.3.2.", 53, 44)), harp2=("hp", P("5.4.3.2.3.4.", 53, 42)), pad=("pd", PAD(53, 70, 3, 38)),
             choir=("ch", PAD(57, 72, 3, 32)), bass=("bs", P("r-----------", 41, 48))),
        [("O Christmas Tree on celesta over harp", tree, "F Dm", "cs:12", "harp pad"),
         ("How lovely are your branches: music box", "G4/.5 A4/.5 Bb4/1 E4/1 G4/1.5 F4/1.5", "C7 F", "mbx:12", "harp pad bass"),
         ("The tune again on glockenspiel, harp falling", tree, "Bb F", "gl:12:-6", "harp2 choir bass"),
         ("Your boughs so green in summertime: celesta, choir", "C5/.5 C5/.5 A4/.5 D5/1.5 C5/.5 C5/.5 Bb4/.5 Bb4/1.5", "F C7", "cs", "harp choir bass"),
         ("...in wintertime: music box and glockenspiel", "Bb4/.5 Bb4/.5 G4/.5 C5/1.5 Bb4/.5 Bb4/.5 A4/.5 A4/1.5", "C7 F", "mbx gl:0:-18", "harp2 pad bass"),
         ("The last line, F major rings", "G4/.5 A4/.5 Bb4/1 E4/1", "C7", "cs:12", "harp pad bass")],
        dict(at=3, chord="F", lead=65, ring=[("pd", 53, 72, 4, 44), ("hp", 53, 74, 4, 48)], bass=("bs", 41, 52)))


def bells():
    P, PAD = gb.P, gb.PAD
    ost = "Bb4/1 A4/.5 Bb4/.5 G4/1"
    return gb.mk("bell-carol", "Bell Carol", "Holiday / new-age bells", 144, 12, 1.5,
        gb.src("Shchedryk (the Carol of the Bells melody)", "Mykola Leontovych", "1916"),
        "Leontovych's four-note ostinato under celesta, tubular bells, glockenspiel and choir, in G minor.",
        "Celesta, tubular bells, glockenspiel, violins, pizzicato strings, harp, choir, warm pad, bass",
        dict(cs=(0, 8), tb=(1, 14), gl=(2, 9), pz=(3, 45), vn=(4, 48), ch=(5, 52), pd=(6, 89), bs=(7, 43), hp=(8, 46)),
        dict(ost=("pz", LINE(ost, 0, 50)), ost2=("hp", LINE(ost, -12, 46)), pad=("pd", PAD(50, 67, 3, 38)),
             choir=("ch", PAD(55, 70, 3, 34)), bass=("bs", P("r-----------", 38, 48))),
        [("The four-note ostinato on celesta", (ost + " ") * 3 + "Bb4/1 G4/2", "Gm Gm Ebmaj7 Gm", "cs:12", "pad"),
         ("A second voice above it on tubular bells", "D5/1 C5/.5 D5/.5 Bb4/1 " * 3 + "D5/1 Bb4/2", "Gm Gm Ebmaj7 Gm", "tb", "ost pad bass"),
         ("Higher still: glockenspiel and choir", "F5/1 Eb5/.5 F5/.5 D5/1 " * 3 + "F5/1 D5/2", "Gm Gm Ebmaj7 Gm", "gl:0:-6", "ost choir bass"),
         ("The falling line on violins over harp", "G5/1 G5/.5 G5/.5 F5/.5 Eb5/.5 D5/1 D5/.5 D5/.5 C5/.5 Bb4/.5 C5/1 C5/.5 C5/.5 D5/.5 C5/.5 G4/3",
          "Eb Gm Cm Gm", "vn cs:12:-20", "ost2 pad bass"),
         ("Bells and choir turn through C minor", "Eb5/1 D5/.5 Eb5/.5 C5/1 D5/1 C5/.5 D5/.5 Bb4/1 C5/1 Bb4/.5 C5/.5 A4/1 D5/1 A4/2",
          "Cm Gm F D", "tb cs:12:-16", "ost choir bass"),
         ("The ostinato alone, G minor rings", ost + " " + ost, "Gm Gm", "cs:12", "pad bass")],
        dict(at=6, chord="Gm", lead=67, ring=[("pd", 50, 69, 4, 44), ("ch", 55, 72, 3, 36)], bass=("bs", 43, 54)))


# --------------------------------------------------------------------------
# jazz (GM brush kit, program 40; sleigh bells from the GS kit)
# --------------------------------------------------------------------------
def jingle():
    P, KEYS, WALK, DR = gb.P, gb.KEYS, gb.WALK, gb.DR
    RIDE, PHAT = 51, 44
    dr = DR((RIDE, "x...x.g.x...x.g."), (PHAT, "....x.......x..."), (JINGLE, "x.g.x.g.x.g.x.g."), v=46)
    soft = DR((JINGLE, "x.g.x.g.x.g.x.g."), v=40)
    chorus = "B4/.5 B4/.5 B4/1 B4/.5 B4/.5 B4/1 B4/.5 D5/.5 G4/.75 A4/.25 B4/2"
    return gb.mk("sleigh-swing", "Sleigh Swing", "Holiday / jazz swing", 96, 8, 1,
        gb.src("Jingle Bells", "James Lord Pierpont", "1857"), "Jingle Bells as a small-group swing tune, with brushes and sleigh bells.",
        "Vibraphone, clarinet, piano, jazz guitar, upright bass, brushes, sleigh bells",
        dict(vb=(0, 11), cl=(1, 71), pn=(2, 0), gt=(3, 26), ep=(4, 0), bs=(5, 32), dr=(9, 40)),
        dict(keys=("ep", KEYS([(0, .5), (1.5, 1)], 4, 46)), walk=("bs", WALK()), two=("bs", P("r.......f.......", 38, 60)),
             dr=("dr", dr), soft=("dr", soft)),
        [("Jingle bells on vibraphone, two-feel bass, sleigh bells", chorus, "Gmaj7 E7 Am7 Bm7", "vb", "keys two dr"),
         ("Oh what fun: clarinet, walking bass",
          "C5/.5 C5/.5 C5/.75 C5/.25 C5/.5 B4/.5 B4/.5 B4/.25 B4/.25 B4/.5 A4/.5 A4/.5 B4/.5 A4/.5 D5/1.5", "Cmaj7 G Am7 D7", "cl", "keys walk dr"),
         ("The chorus up a fourth, in C, on piano", up(chorus, 5), "Cmaj7 A7 Dm7 Em7", "pn", "keys walk dr"),
         ("...a one-horse open sleigh: clarinet and vibraphone",
          "F5/.5 F5/.5 F5/.75 F5/.25 F5/.5 E5/.5 E5/.5 E5/.25 E5/.25 G5/.5 G5/.5 F5/.5 D5/.5 C5/2", "Fmaj7 Cmaj7 G7 Cmaj7", "cl vb:0:-16", "keys walk dr"),
         ("Dashing through the snow: guitar, sleigh bells only",
          "D4/.5 B4/.5 A4/.5 G4/.5 D4/1.5 D4/.25 D4/.25 D4/.5 B4/.5 A4/.5 G4/.5 E4/2", "Gadd9 Em7 Gmaj7 Cmaj7", "gt:12", "keys two soft"),
         ("Jingle all the way, back to G", "B4/.5 D5/.5 G4/.75 A4/.25 B4/1 A4/1", "Am7 D", "vb", "keys walk dr")],
        dict(at=4, chord="Gadd9", lead=67, ring=[("ep", 55, 72, 4, 50)], bass=("bs", 43, 66)), swing=True)


def merry():
    P, PAD, KEYS, WALK, DR = gb.P, gb.PAD, gb.KEYS, gb.WALK, gb.DR
    RIDE, PHAT = 51, 44
    dr = DR((RIDE, "x...x.g.x..."), (PHAT, "....x......."), (JINGLE, "x.......g..."), v=46)
    return gb.mk("merry-waltz", "Merry Waltz", "Holiday / jazz waltz", 144, 12, 1.5,
        gb.src("We Wish You a Merry Christmas", "English traditional", "16th c."), "We Wish You a Merry Christmas as a piano-trio jazz waltz.",
        "Piano, clarinet, vibraphone, strings, upright bass, brushes, sleigh bells",
        dict(pn=(0, 0), cl=(1, 71), vb=(2, 11), lh=(3, 0), st=(4, 49), bs=(5, 32), dr=(9, 40)),
        dict(keys=("lh", KEYS([(1, .5), (2.5, .5)], 3, 46)), walk=("bs", WALK(64)), one=("bs", P("r-------f---", 38, 62)),
             dr=("dr", dr), pad=("st", PAD(55, 72, 3, 30))),
        [("We wish you a merry Christmas, on piano", "G4/1 G4/.5 A4/.5 G4/.5 F#4/.5 E4/1 E4/1 E4/1 A4/1 A4/.5 B4/.5 A4/.5 G4/.5 F#4/1 D4/2",
          "Gmaj7 Cmaj7 A7 D7", "pn:12", "keys one dr"),
         ("...and a happy new year: clarinet", "B4/1 B4/.5 C5/.5 B4/.5 A4/.5 G4/1 E4/1 D4/.5 D4/.5 E4/1 A4/1 F#4/1 G4/3",
          "B7 B7 B7 Em7 Em7 Em7 Cmaj7 Cmaj7 D7 Gmaj7 Gmaj7 Gmaj7", "cl", "keys one dr"),
         ("Good tidings we bring: vibraphone, walking bass, strings", "G4/1 G4/1 G4/1 F#4/2 F#4/1 G4/1 F#4/1 E4/1 D4/3",
          "Gmaj7 D7 Cmaj7 D7", "vb:12", "keys walk dr pad"),
         ("...to you and your kin: piano", "B4/1 A4/1 G4/1 D5/1 D4/1 D4/.5 D4/.5 E4/1 A4/1 F#4/1 G4/3",
          "Em7 Em7 Em7 Bm7 Bm7 Bm7 Cmaj7 Am7 D7 Gmaj7 Gmaj7 Gmaj7", "pn:12", "keys one dr"),
         ("The tune in E minor on clarinet, no drums", "E4/1 E4/.5 F#4/.5 E4/.5 D#4/.5 C4/1 C4/1 C4/1 F#4/1 F#4/.5 G4/.5 F#4/.5 E4/.5 D#4/1 B3/2",
          "Em Am B7 B7", "cl:12", "keys walk pad"),
         ("A merry Christmas, G major seventh", "D5/1 D4/.5 D4/.5 E4/1 A4/1 F#4/2", "Bm7 Bm7 Bm7 Cmaj7 Am7 D7", "pn:12 vb:12:-16", "keys one dr")],
        dict(at=6, chord="Gmaj7", lead=67, ring=[("lh", 54, 72, 4, 50), ("st", 55, 74, 3, 32)], bass=("bs", 43, 66)), swing=True)


def godrest():
    P, KEYS, WALK, DR = gb.P, gb.KEYS, gb.WALK, gb.DR
    RIDE, PHAT = 51, 44
    dr = DR((RIDE, "x...x.g.x...x.g."), (PHAT, "....x.......x..."), v=46)
    rest = "E4/1 E4/1 B4/1 B4/1 A4/1 G4/1 F#4/.5 E4/1.5"
    dismay = "D4/1 E4/1 F#4/1 G4/1 A4/1 B4/3"
    return gb.mk("comfort-and-joy", "Comfort and Joy", "Holiday / jazz minor swing", 96, 8, 1,
        gb.src("God Rest Ye Merry, Gentlemen", "English traditional", "18th c."), "God Rest Ye Merry, Gentlemen as a minor-key cool-jazz quartet.",
        "Tenor sax, muted trumpet, piano, vibraphone, electric piano, upright bass, brushes",
        dict(sx=(0, 66), mt=(1, 59), pn=(2, 0), ep=(3, 4), bs=(4, 32), vb=(5, 11), dr=(9, 40)),
        dict(keys=("ep", KEYS([(0, .5), (1.5, 1)], 4, 46)), keys2=("ep", KEYS([(1, .5), (2.5, 1)], 4, 44)), walk=("bs", WALK()),
             bass=("bs", P("r.......f.......", 33, 60)), dr=("dr", dr)),
        [("God rest ye merry, gentlemen, on tenor sax", rest, "Em7 Em7 Am7 Em7", "sx", "keys bass dr"),
         ("Let nothing you dismay: walking bass", dismay, "Em7 Gmaj7 Bm7 B7", "sx", "keys walk dr"),
         ("Remember Christ our Saviour: muted trumpet", rest, "Em7 Gmaj7 Cmaj7 Em7", "mt", "keys2 walk dr"),
         ("The answer on piano, new chords", dismay, "Cmaj7 Gmaj7 Bm7 B7", "pn:12", "keys bass dr"),
         ("O tidings of comfort and joy: sax and vibraphone", "G4/.5 A4/.5 B4/1 C5/1 B4/1 A4/1 G4/1 F#4/.5 E4/1.5",
          "Gmaj7 Cmaj7 Am7 Em7", "sx vb:12:-16", "keys2 walk dr"),
         ("Comfort and joy, ending on E minor", "B4/1 A4/1 G4/1 F#4/1", "Cmaj7 Am7 Em7 B7", "sx", "keys bass dr")],
        dict(at=4, chord="Em7", lead=64, ring=[("ep", 52, 71, 4, 50), ("vb", 55, 74, 3, 44)], bass=("bs", 40, 66)), swing=True)


# --------------------------------------------------------------------------
# classical
# --------------------------------------------------------------------------
def deck():
    P, PAD = gb.P, gb.PAD
    halls = "D5/1.5 C5/.5 B4/1 A4/1 G4/1 A4/1 B4/.5 G4/1.5"
    return gb.mk("holly-concerto", "Holly Concerto", "Holiday / baroque", 96, 8, 1,
        gb.src("Deck the Halls (Nos Galan)", "Welsh traditional", "18th c."), "Deck the Halls as a small baroque concerto: strings, recorder, oboe, harpsichord.",
        "Violins, recorder, oboe, harpsichord, cello, strings",
        dict(vn=(0, 48), rc=(1, 74), ob=(2, 68), hc=(3, 6), ce=(4, 42), st=(5, 49)),
        dict(hc=("hc", P("1.234.2.", 50, 46)), bass=("ce", P("r.r.r.r.", 38, 58)), held=("ce", P("r-------", 38, 54)),
             pad=("st", PAD(55, 72, 3, 34))),
        [("Deck the halls on violins over harpsichord", halls, "G G C G", "vn", "hc bass"),
         ("Fa la la: recorder and oboe", "A4/.5 B4/.5 C5/.5 A4/.5 B4/1.5 A4/.5 G4/1 F#4/1 G4/2", "Am7 Am7 G G C D G G", "rc:12 ob:0:-16", "hc bass pad"),
         ("'Tis the season: oboe, in E minor", halls, "Em Em C G", "ob", "hc held pad"),
         ("Don we now our gay apparel: violins", "A4/1.5 B4/.5 C5/1 A4/1 B4/1.5 C5/.5 D5/2", "Am7 D7 Em D", "vn", "hc bass pad"),
         ("A fa-la-la turn on recorder, harpsichord", "B4/.5 C5/.5 D5/1 B4/.5 C5/.5 D5/1 E5/.5 D5/.5 C5/.5 B4/.5 A4/2", "G G C D", "rc:12", "hc held"),
         ("The last fa-la-la, G major rings", "B4/1.5 A4/.5 G4/1 F#4/1", "G G C D", "vn rc:12:-18", "hc bass pad")],
        dict(at=4, chord="G", lead=67, ring=[("st", 55, 74, 4, 46), ("hc", 50, 69, 4, 52)], bass=("ce", 43, 62)))


def joy():
    P, PAD = gb.P, gb.PAD
    return gb.mk("joy-brass", "Joyful Brass", "Holiday / brass and organ", 96, 8, 1,
        gb.src("Joy to the World (Antioch)", "Lowell Mason, after Handel", "1839"), "Joy to the World for trumpets, horns, organ, choir and timpani.",
        "Trumpet, French horn, trombones, violins, church organ, choir, strings, timpani, contrabass",
        dict(tp=(0, 56), hn=(1, 60), tb=(2, 57), vn=(3, 48), og=(4, 19), ch=(5, 52), st=(6, 49), ti=(7, 47), bs=(8, 43)),
        dict(organ=("og", PAD(50, 69, 4, 40)), brass=("tb", P("c.......c.......", 48, 50)), bass=("bs", P("r...r...", 38, 58)),
             timp=("ti", P("r.......f.......", 38, 58)), choir=("ch", PAD(55, 72, 3, 36)), pad=("st", PAD(55, 72, 3, 38))),
        [("Joy to the world on trumpet over organ", "D5/1 C#5/.75 B4/.25 A4/1.5 G4/.5 F#4/1 E4/1 D4/2", "D A D G D A D D", "tp", "organ bass"),
         ("Let earth receive her King: horn, strings, timpani", "R/.5 A4/.5 B4/1.5 B4/.5 C#5/1.5 C#5/.5 D5/3", "G G G A A D D D", "hn", "pad bass timp"),
         ("And heaven and nature sing: violins and choir", "F#4/.5 F#4/.5 F#4/.5 F#4/.5 F#4/.75 G4/.25 A4/5", "D Bm D A", "vn:12", "choir bass"),
         ("...and nature sing: the trumpet answers", "G4/.5 F#4/.5 E4/.5 E4/.5 E4/.75 F#4/.25 G4/5", "Em A Em7 A7", "tp:12", "organ bass timp"),
         ("And heaven, and heaven: full brass", "F#4/.5 D5/1 D5/.5 B4/1 A4/.75 G4/.25 F#4/1 G4/1 F#4/2", "D D G G D D Em D", "tp hn:-12:-10", "organ brass bass timp"),
         ("...and nature sing, D major rings", "G4/1 F#4/1 E4/2", "G D A7 A7", "tp hn:-12:-12", "organ bass timp")],
        dict(at=4, chord="D", lead=62, ring=[("og", 50, 69, 4, 50), ("st", 50, 74, 4, 46), ("ch", 55, 72, 3, 40)], bass=("bs", 38, 64)))


def hark():
    P, PAD = gb.P, gb.PAD
    herald = "D4/1 G4/1 G4/1.5 F#4/.5 G4/1 B4/1 B4/.5 A4/1.5"
    return gb.mk("herald-choir", "Herald Choir", "Holiday / choral", 96, 8, 1,
        gb.src("Hark! The Herald Angels Sing (Festgesang)", "Felix Mendelssohn", "1840"),
        "Mendelssohn's Hark! The Herald Angels Sing for trumpet, horn, oboe, choir and organ.",
        "Trumpet, French horn, oboe, choir, church organ, strings, cello, timpani",
        dict(tp=(0, 56), hn=(1, 60), ob=(2, 68), ch=(3, 52), og=(4, 19), st=(5, 48), ce=(6, 42), ti=(7, 47)),
        dict(organ=("og", PAD(50, 69, 4, 38)), choir=("ch", PAD(55, 72, 3, 36)), pad=("st", PAD(55, 72, 3, 38)),
             bass=("ce", P("r...r...", 38, 56)), timp=("ti", P("r.......f.......", 38, 58))),
        [("Hark! the herald angels sing, on trumpet over organ", herald, "G Em G D", "tp", "organ bass"),
         ("Glory to the newborn King: choir and strings", "D5/1 D5/1 D5/1.5 C5/.5 B4/1 A4/1 B4/2", "G D7 Em G", "tp hn:-12:-14", "choir pad bass timp"),
         ("Peace on earth: oboe, softer", herald, "Em C G D", "ob:12", "pad bass"),
         ("God and sinners reconciled: horn and strings", "D5/1 A4/1 A4/1.5 F#4/.5 F#4/1 E4/1 D4/2", "D Bm A D", "hn", "organ pad bass"),
         ("Joyful all ye nations rise: full brass and timpani", "D5/1 D5/1 D5/1 G4/1 C5/1 B4/1 B4/.5 A4/1.5", "G G G G7 C G D D",
          "tp hn:-12:-10", "organ choir bass timp"),
         ("Glory to the newborn King, G major rings", "D5/1.5 C5/.5 B4/1 A4/1", "G G D D", "tp hn:-12:-12", "organ choir bass")],
        dict(at=4, chord="G", lead=67, ring=[("og", 50, 69, 4, 48), ("ch", 55, 72, 3, 42), ("st", 55, 74, 4, 44)], bass=("ce", 43, 64)))


def greensleeves():
    P, PAD = gb.P, gb.PAD
    answer = "C5/2 A4/1 A4/1.5 G#4/.5 A4/1 B4/2 G#4/1 E4/3"
    king = "G5/3 G5/1.5 F#5/.5 E5/1 D5/2 B4/1 G4/1 A4/.5 B4/1.5"
    return gb.mk("winter-greensleeves", "Winter Greensleeves", "Holiday / renaissance", 144, 12, 1.25,
        gb.src("Greensleeves (What Child Is This)", "English traditional", "16th c."), "What Child Is This on recorder, violin and flute over guitar and harp.",
        "Recorder, violin, flute, nylon guitar, harp, cello, strings",
        dict(rc=(0, 74), vn=(1, 40), fl=(2, 73), gt=(3, 24), hp=(4, 46), ce=(5, 42), st=(6, 49)),
        dict(lute=("gt", P("1.2.3.4.3.2.", 48, 46)), harp=("hp", P("1.2.3.4.5.3.", 52, 42)), pad=("st", PAD(52, 69, 3, 34)),
             bass=("ce", P("r-----------", 36, 50))),
        [("What Child Is This on recorder over guitar", "C5/2 D5/1 E5/1.5 F5/.5 E5/1 D5/2 B4/1 G4/1 A4/.5 B4/1.5", "Am C G Em", "rc", "lute bass"),
         ("The answer on violin", answer, "Am F E Am", "vn", "lute pad bass"),
         ("This, this is Christ the King: recorder and flute", king, "C Em G Em", "rc fl:0:-16", "harp pad bass"),
         ("The answer again, cello and harp", answer, "F Dm E7 Am", "ce:-12", "harp pad"),
         ("The refrain on violin, guitar beneath", king, "Am Em G Em", "vn fl:0:-18", "lute bass"),
         ("The last line, A minor rings", "C5/1.5 B4/.5 A4/1 G#4/1.5 F#4/.5 G#4/1", "Am E", "rc", "lute pad bass")],
        dict(at=6, chord="Am", lead=69, ring=[("st", 52, 72, 4, 42), ("hp", 52, 74, 4, 46)], bass=("ce", 45, 56)))


def clips(module, genre):
    global vb, gb
    vb, gb = module, genre
    return dict(silentnight=silentnight, tannenbaum=tannenbaum, bells=bells, jingle=jingle, merry=merry, godrest=godrest,
                deck=deck, joy=joy, hark=hark, greensleeves=greensleeves)
