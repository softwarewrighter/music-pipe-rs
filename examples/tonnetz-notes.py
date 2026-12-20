"""Render the piano notes the Tonnetz live demo plays its chords from.

The page sounds each chord at its real pitches (the keyboard's by position,
the progressions voice-led by live/tonnetz.xtl), so it needs every note,
not 24 fixed chords: MIDI 21 (A0) to 108 (C8), the 88 keys, each seq | to-midi |
fluidsynth (GeneralUser GS) | ffmpeg (trim, fade). Every note gets the
same gain, so chords made of them keep the piano's own balance.
Output: <out>/<midi>.mp3.

    .venv/bin/python examples/tonnetz-notes.py [out_dir] [patch]
"""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN = ROOT / "target" / "release"
SF2 = Path.home() / "github/softwarewrighter/midi-cli-rs/soundfonts/GeneralUser_GS.sf2"
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "pages" / "tonnetz" / "notes"
PATCH = int(sys.argv[2]) if len(sys.argv) > 2 else 0       # 0 = acoustic grand piano
SECONDS = 2.6


def name(midi):
    return f"{NAMES[midi % 12]}{midi // 12 - 1}"


def run(cmd, data=""):
    """data is the stage's standard input (empty: seq must not wait on a terminal)."""
    return subprocess.run([str(c) for c in cmd], input=data, capture_output=True, text=True, check=True).stdout


def render(m, tmp):
    stream = run([BIN / "seq", "--notes", f"{name(m)}/1*84", "--bpm", 60, "--ch", 0, "--patch", PATCH])
    mid, raw = tmp / f"{m}.mid", tmp / f"{m}.wav"
    run([BIN / "to-midi", "--out", mid], stream)
    run(["fluidsynth", "-ni", "-g", "0.7", "-r", 44100, "-F", raw, SF2, mid])
    mp3 = OUT / f"{m}.mp3"
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-t", SECONDS, "-af",
         f"afade=t=out:st={SECONDS - 0.9}:d=0.9", "-ar", 44100, "-ac", 1,
         "-codec:a", "libmp3lame", "-q:a", 5, mp3])
    return mp3


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        for m in range(21, 109):
            render(m, Path(t))
    print(f"{OUT}: 88 notes, {name(21)} to {name(108)}")


if __name__ == "__main__":
    main()
