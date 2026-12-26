"""Export short review clips, reusing exact frames and uncompressed mix.
The 17-second clip crosses the timeline seam in the middle of one playback.
"""
from pathlib import Path
import argparse
import os
import re
import subprocess
import sys
import tempfile
import wave
import numpy as np

here = Path(__file__).resolve().parent
src = here / "src"


def render(name, start_frame, duration, master, out, aspect="wide"):
    fps = 30 if aspect == "square" else 60
    count = duration * fps
    with tempfile.TemporaryDirectory(prefix="vessel-clip-") as td:
        temp = Path(td)
        picture = (src / "film.cpp").read_text()
        picture = picture.replace("const F sec = n / F(framesPerSecond());",
                                   f"const F sec = ((n + {start_frame}) % {38 * fps}) / {fps}.;")
        picture = picture.replace("0, 38 * framesPerSecond(), render", f"0, {count}, render")
        if "const F sec = ((" not in picture or f"0, {count}, render" not in picture:
            raise ValueError("Timeline markers in film.cpp have changed")
        (temp / "clip.cpp").write_text(picture)
        encoder = re.sub(r"\b38\b", str(duration), (src / "encode.swift").read_text())
        encoder = encoder.replace("10 * fps", f"{duration} * fps")
        (temp / "encode.swift").write_text(encoder)
        with wave.open(str(master), "rb") as track:
            assert (track.getnchannels(),track.getsampwidth(),track.getframerate()) == (2,2,48000)
            if track.getnframes() != 38 * 48000:
                raise ValueError("Expected a 38-second stereo master")
            raw = np.frombuffer(track.readframes(track.getnframes()), "<i2").reshape(-1,2)
        source = np.arange(duration * 48000) + start_frame * (48000 // fps)
        clip = raw[source % len(raw)].astype(float)
        # Preserve the film seam. De-click only the outside of each standalone preview.
        clip[:288] *= np.linspace(0, 1, 288)[:,None]
        clip[-3648:] *= np.linspace(1, 0, 3648)[:,None]
        with wave.open(str(temp / "excerpt.wav"), "wb") as writer:
            writer.setparams((2,2,48000,0,"NONE","NONE"))
            writer.writeframes(np.rint(clip).astype("<i2").tobytes())
        movie = out / (name + " preview.mp4")
        if movie.exists():
            raise FileExistsError(movie)
        def run(args):
            subprocess.run(args, check=True, cwd=here)
        run(["clang++", "-O3", "-std=c++20", "-mcpu=native", "-ffast-math",
             "-I", str(src), "-framework", "CoreGraphics", "-framework", "ImageIO",
             "-framework", "CoreFoundation", "-framework", "CoreText",
             str(temp / "clip.cpp"), "-o", str(temp/"film")])
        binary = str(temp/"encode")
        run(["swiftc","-O","-suppress-warnings",str(temp / "encode.swift"),"-o",binary])
        with subprocess.Popen([str(temp/"film"),aspect,"movie"], cwd=here, stdout=subprocess.PIPE,
                              env={**os.environ, "RIVER_OUT": str(temp)}) as frames:
            subprocess.run([binary,"--aspect",aspect,"--out",str(movie),
                           "--audio",str(temp/"excerpt.wav")], cwd=here,
                           stdin=frames.stdout, check=True)
            if frames.wait():
                raise ValueError("Picture pipe failed")
        run([binary,"--probe",str(movie)])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("cut", choices=("save","loop","disc","both","all"))
    p.add_argument("destination",type=Path)
    p.add_argument("--mix", type=Path, help="Use a 38-second stereo master instead of rebuilding it")
    args = p.parse_args()
    out = args.destination.resolve()
    out.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(prefix="vessel-audio-") as td:
        master = args.mix
        if master is None:
            master = Path(td) / "mix.wav"
            subprocess.run([sys.executable, "-B", str(src / "needle_mix.py"), str(master)], check=True)
        if args.cut in ("disc", "all"):
            render("Hydrate and ship", 615, 13, master, out, aspect="square")
        if args.cut in ("save", "both", "all"):
            render("Save and meter", 915, 12, master, out)
        if args.cut in ("loop", "both", "all"):
            render("Loop", 1890, 17, master, out)
