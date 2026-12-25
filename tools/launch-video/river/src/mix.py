"""Render the 30-second effects-only mix with Python 3 and NumPy.

The opening uses the original River Flight samples. All later sounds are edits
of two dry Sound recordings. Supply the output WAV path as the only argument.
"""

from pathlib import Path
import sys
import wave

import numpy as np


MEDIA = Path(__file__).resolve().parents[1] / "media"
SR = 48_000
DURATION = 30


def sample(seconds):
    return round(seconds * SR)


def db(value):
    return 10 ** (value / 20)


def peak(x):
    return np.max(np.abs(x))


def read(name):
    with wave.open(str(MEDIA / name), "rb") as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (2, 2, SR):
            raise ValueError(f"Expected stereo 48 kHz PCM16 in {name}")
        return np.frombuffer(source.readframes(source.getnframes()), "<i2").reshape(-1, 2) / 32768


def filter_audio(x, points):
    # A padded transform keeps the ends of short sound edits independent.
    pad = 4096
    buf = np.pad(x, ((pad, pad), (0, 0)))
    freq = np.fft.rfftfreq(len(buf), 1 / SR)
    response = db(np.interp(freq, *zip(*points)))
    spectrum = np.fft.rfft(buf, axis=0) * response[:, None]
    return np.fft.irfft(spectrum, n=len(buf), axis=0)[pad:-pad]


def ramp(time, start, end):
    p = np.clip((time - start) / (end - start), 0, 1)
    return p * p * (3 - 2 * p)


def edge(x, attack=.003, release=.016):
    time = np.arange(len(x)) / SR
    end = len(x) / SR
    return x * (ramp(time, 0, attack) * ramp(time, end, end - release))[:, None]


def cut(source, start, end, *fades):
    return edge(source[sample(start):sample(end)], *fades)


def varispeed(x, ratio):
    if ratio == 1:
        return x
    at = np.arange(0, len(x) - 1, ratio)
    positions = np.arange(len(x))
    return np.column_stack([np.interp(at, positions, channel) for channel in x.T])


def place(bus, x, at, level, pan=0., travel=0., speed=1., sync=False):
    """By default align the beginning. Sync a transient by its peak when requested."""
    clip = varispeed(x, speed)
    start = sample(at)
    if sync:
        start -= np.argmax(np.max(abs(clip), axis=1))
    p = pan + travel * ramp(np.arange(len(clip)) / len(clip), .08, .93)
    image = np.sqrt(np.column_stack((1 - p, 1 + p)))
    a, b = max(0, -start), min(len(clip), len(bus) - start)
    bus[start + a:start + b] += (clip[a:b] * image[a:b]) * (db(level) / peak(clip))


def make_room(bus, desk):
    # Two short room-tone edits between actions. Keep the desk quiet and
    # consistent across cuts. Ebb when the record is handled, then recede.
    bed = np.zeros_like(bus)
    for i, pos in enumerate(np.arange(2.81, DURATION, 1.66)):
        if i % 2:
            tone = cut(desk, 11.88, 13.99, .30, .34)[:, ::-1]
        else:
            tone = cut(desk, .19, 2.51, .41, .44)
        place(bed, tone, pos, -30, speed=(1., .92, .97, .95)[i % 4])
    bed = filter_audio(bed, [(0, -65), (48, -26), (95, -4), (145, -5),
                            (268, 1), (890, -3), (3250, -6), (12500, -15), (19400, -30)])
    time = np.arange(len(bus)) / SR
    profile = np.interp(time, [3, 4, 7, 10, 12, 15, 19, 24, 26.5, 28.9, 30],
                       [-49, -42, -46, -39, -43, -42, -44, -41, -47, -48, -56])
    bus += bed * db(profile[:, None]) / np.sqrt(np.mean(bed ** 2))


def record(bus, desk):
    # One quiet scratch catches the stylus each revolution at 33 1/3 rpm.
    needle = cut(desk, 7.179, 7.358)
    catch = cut(desk, 5.716, 5.79)
    place(bus, needle, 10.51, -18, -.16, speed=.72, sync=True)
    for turn in range(9):
        at = 10.57 + turn * 1.8
        level = (-29, -29, -34, -30, -32, -31, -33, -31, -34)[turn]
        place(bus, catch, at, level, -.11, speed=.72, sync=True)
        place(bus, catch, at + .047, level - 6, -.16, speed=1.06, sync=True)
        place(bus, catch, at + .79, level - 5, .21, speed=.48, sync=True)


def close_reflections(x):
    # Same short wooden-room reflections on all desk objects. Only the recorded
    # material excites this tail. Keep the direct sound precise for the clicks.
    damped = filter_audio(x, [(0, -52), (60, -14), (155, -2), (630, 0),
                              (2600, -1), (6200, -10), (16200, -48)])
    for delay, gain in [(.011, -18), (.019, -21), (.033, -22), (.056, -26), (.089, -31)]:
        n = sample(delay)
        x[n:] += damped[:-n, ::-1] * db(gain)


def mix():
    flight = read("flight.wav")
    desk = read("room.wav")
    foley = read("foley.wav")
    bus = np.zeros((DURATION * SR, 2))
    make_room(bus, desk)
    record(bus, desk)

    # Two different weights of stock, dry graphite, and the felt of a sleeve.
    light = cut(desk, 5.277, 5.701, .017, .029)
    turn = cut(desk, 6.305, 6.98, .024, .052)
    graphite = filter_audio(cut(desk, 3.56, 4.214, .058, .085),
                            [(0, -58), (180, -17), (660, -9), (2200, 2), (6600, 6), (17500, 0)])
    sleeve = cut(desk, 3.16, 4.38, .079, .121)
    paper = cut(desk, 4.55, 4.971, .019, .076)
    stop = cut(desk, 4.411, 4.603)
    key = cut(desk, 11.58, 11.862, .004, .079)
    click = cut(foley, .13, .33)
    latch = cut(foley, 8.805, 9.11, .002, .054)

    # The landscape settles into printed color. One mark, a deliberate pause,
    # and then a second stroke that extends the underline into the data.
    place(bus, paper, 3.16, -29, .13, -.23, .62)
    place(bus, edge(sleeve[:sample(.82)], .13, .19), 3.71, -29, -.21, .37, .61)
    place(bus, graphite, 6.003, -19, -.31, .55, 1.48)
    place(bus, light, 6.08, -22, -.20, .36, 1.43)
    place(bus, edge(graphite[::-1], .046, .122), 7.09, -23, -.28, .46, .71)
    place(bus, stop, 8.27, -21, .28, speed=.87, sync=True)

    # Sleeve out of the jacket. Place the button sound on the downstroke,
    # release the mouse off the beat, then turn to the benchmark sheet.
    place(bus, sleeve, 9.64, -17, .18, -.44, 1.23)
    place(bus, light, 9.91, -18, .12, -.23, .76)
    place(bus, click, 11.83, -10, -.08, speed=1.01, sync=True)
    place(bus, key, 11.833, -18, -.08, speed=1.34, sync=True)
    place(bus, click, 11.944, -17, -.06, speed=1.19, sync=True)
    place(bus, turn, 12.74, -11, .31, -.55, .94)
    place(bus, light, 12.829, -19, .23, -.42, .69)
    place(bus, paper, 14.703, -18, -.18, .34, 1.111)

    # Real key runs keep the irregular pressure and cadence of the typist.
    keys = filter_audio(desk, [(0, -58), (70, -12), (225, -1), (354, -2),
                               (1150, 2), (3200, 7), (5800, 9), (16400, 1)])
    line = cut(keys, 8.849, 9.949, .019, .046)
    word = cut(keys, 10.49, 11.123, .019, .048)
    place(bus, edge(line[sample(.33):]), 15.39, -13, .08, -.09, 1.04)
    place(bus, word, 16.47, -11, -.07, .11, 1.17)
    place(bus, edge(line[:sample(.36)]), 17.22, -12, -.12, .12, 1.26)
    place(bus, click, 18.12, -10, .11, speed=.95, sync=True)
    place(bus, key, 18.122, -18, .11, speed=1.39, sync=True)
    place(bus, click, 18.208, -17, .15, speed=1.12, sync=True)

    # Layered pages slide home in the sleeve. A single gentle contact on wood.
    place(bus, light, 19.16, -19, -.24, .41, .92)
    place(bus, turn, 19.51, -17, .17, -.30, 1.17)
    place(bus, paper, 19.96, -19, -.12, .32, 1.2)
    place(bus, sleeve, 20.26, -17, .24, -.28, 1.04)
    place(bus, stop, 21.28, -12, -.05, speed=.77, sync=True)
    place(bus, key, 21.283, -17, -.03, speed=.55, sync=True)
    place(bus, paper, 22.89, -21, -.15, .29, .69)
    place(bus, graphite, 23.07, -24, -.16, .29, 1.45)

    # A final thought, the next line, a breath, then Return.
    place(bus, line, 26.365, -10, .02, -.08, .97)
    place(bus, word, 27.593, -10, -.03, .09, 1.04)
    place(bus, edge(line[sample(.32):sample(.56)]), 28.145, -11, .02, .02, 1.07)
    place(bus, key, 28.82, -10, .12, speed=.82, sync=True)
    place(bus, latch, 28.824, -16, .07, speed=1.15, sync=True)
    place(bus, stop, 28.96, -23, .11, speed=1.28, sync=True)

    # The recorded thocks have a soft, round body. Separate little keycap
    # releases from the click track give individual fingers some definition.
    cap = filter_audio(click, [(0, -47), (540, -10), (2200, 3), (6400, 1), (16000, -8)])
    for i, stamp in enumerate([15.55, 15.73, 15.94, 16.63, 16.85, 17.28, 17.39,
                               26.44, 26.61, 26.89, 27.09, 27.18, 27.39,
                               27.67, 27.84, 27.96, 28.16, 28.29]):
        place(bus, cap, stamp, -26 + i % 5, .08 - .045 * (i % 4),
              speed=1.32 + .051 * (i % 6), sync=True)

    close_reflections(bus)
    # Keep light mechanical sounds audible on small speakers.
    bus = edge(bus, .002, .84) * db(4.5)
    bus[:len(flight)] = flight
    if not 0 < peak(bus) < 32767 / 32768:
        raise ValueError("Check mix peaks before export")
    return bus


if __name__ == "__main__":
    audio = mix()
    with wave.open(str(Path(sys.argv[1]).resolve()), "wb") as output:
        output.setparams((2, 2, SR, len(audio), "NONE", "NONE"))
        output.writeframes(np.rint(audio * 32768).astype("<i2").tobytes())
    print("Seconds", len(audio) / SR, "peak dBFS", round(20 * np.log10(peak(audio)), 2))
