"""Vessel. Stereo score and effects, 38 seconds at 48 kHz.

The bass and breakbeat cue is an original Sound recording. The stylus
and keyboard use the project's separate, dry Sound recordings. Picture
and foley share the same clock, in seconds from the first picture.
"""
import argparse
import wave
import numpy as np
from mix import SR, cut, db, edge, filter_audio, peak, place, read, mix, ramp

SECONDS = 38


def level(audio, points):
    return db(np.interp(np.arange(len(audio))/SR, *zip(*points)))[:,None]


def choose(bus, source, start, end, at, gain=0, fade_in=.022, fade_out=.04):
    piece = cut(source, start, end, fade_in, fade_out)
    i = round(at*SR)
    bus[i:i+len(piece)] += piece * db(gain)


def cue():
    raw = read("side-a.wav")
    v = np.zeros_like(raw)
    choose(v, raw, 0, 23.467, 0, 0, .008, .083)
    # Move the six percussive clicks half a second earlier. Leave a
    # beat for the record and the two inserts to meet.
    choose(v, raw, 23.951, 26.926, 23.451, .35, .022, .134)
    choose(v, raw, 26.903, 44, 26.903, 0, .056, .092)
    v *= level(v, [(0,1.2),(.81,1.2),(.96,0),(4.78,0),(5.48,-.62),
                   (6,.1),(6.74,-1.66),(7.03,-1.9),(7.46,-.45),(8.55,-1),
                   (8.84,-1.87),(9.04,.42),(11.,-.85),(12.77,-.59),
                   (13.12,-1.19),(13.39,-1.59),(14,.43),(17.23,.13),
                   (18.8,-.67),(20.23,-1.64),(20.92,-1.31),(21.47,0),
                   (23,.2),(23.47,.35),(26.51,.35),(27,.65),(28.12,-.26),
                   (29.67,-.56),(30.27,-1),(31.04,.87),(33.01,.93),(34.04,.6),
                   (35.22,-1.21),(35.44,-.39),(36.22,.72),(37.12,.68),
                   (38.86,.24),(39.36,-1.56),(40.43,-1.94),(40.88,-2),
                   (41,-6),(42.08,-7),(42.52,-4),(42.85,1.4),(44,2.5)])
    # Keep very low energy in mono and bring up the damped string
    # transients. Add upper partials from the bass for small speakers.
    mid = (v[:, :1] + v[:, 1:])*.5
    sd = filter_audio(v-mid, [(0,-82),(100,-37),(180,-5),(580,1.55),(1200,1.41),
                              (4000,1.9),(8800,1.9),(16000,1.32)])
    mid = filter_audio(mid, [(0,-80),(22,-32),(34,-6),(61,-2.5),(113,-1.8),
                             (165,-1.4),(250,-.7),(320,1.05),(540,2.38),(1000,3.1),
                             (1800,3.92),(3000,4.1),(6300,4.2),(10400,3.62),
                             (15800,.85),(19000,-3),(22000,-32)])
    bass = filter_audio(mid, [(0,-67),(54,-11),(104,-.9),(230,0),(285,-.92),
                              (390,-21),(550,-68)])
    skin = filter_audio(np.tanh(bass*9.3+.31),[(0,-86),(170,-57),(260,-43),
              (350,-30),(510,-26.3),(750,-27),(1100,-32),(2000,-51),(3400,-84)])
    v = mid + sd + skin
    # Close early reflections. Keep the attack on axis.
    band = filter_audio(v,[(0,-90),(123,-62),(375,-8),(660,0),(4200,0),(10000,-12)])
    for n,amp in [(655,-22.7),(1003,-26.6),(1729,-27.5),(2111,-31.2)]:
        v[n:] += band[:-n,::-1]*db(amp)
    return v


def edit_music():
    """The opening breathes for two more seconds. Open the main break
    for Blood and Save. The assembled sleeve lands on the downbeat at 29.
    Edit just ahead of the kick so that each attack stays intact.
    """
    source = cue()
    music = np.zeros((SECONDS*SR, 2))
    # Source in, source out, new downbeat. Retain two beats of stylus
    # and the original filtered runout at the close.
    sections = [(0, 7, 2), (13, 15, 9), (7, 11, 11),
                (19, 21, 15), (11, 15, 17), (21, 29, 21), (33, 37, 29), (39, 44, 33)]
    for n, (left, right, at) in enumerate(sections):
        lead, tail = (.058 if n else 0), (.018 if right < 44 else 0)
        choose(music, source, left-lead, right-tail, at-lead,
               0, .04 if lead else .008, .04 if tail else .01)
    # Make room at the impact, the form submit and key passes. These
    # rides leave the surrounding drum hits at their original level.
    return music * level(music, [
        (0, 0), (9.323, 0), (9.478, -6.7), (9.64, -5.32), (9.943, 0),
        (10.773, 0), (10.863, -2.4), (10.913, -2.4), (10.973, 0),
        (14.515, 0), (14.783, -1.24), (15.04, 0),
        (18.316, 0), (18.459, -4.2), (18.613, -3.9), (18.819, 0),
        (19.692, 0), (19.831, -2.6), (19.92, -1.9), (20.03, 0),
        (20.81, 0), (20.962, -1.64), (21.102, -1.03), (21.38, 0),
        (27.166, 0), (27.262, -1.69), (27.34, -1.7), (27.464, 0),
        (29.084, 0), (29.231, -1.3), (29.9, -1.23), (30.14, 0),
        (30.364, 0), (30.475, -3.38), (30.52, -3.31), (30.674, 0),
        (33.041, 0), (33.353, -2.54), (34.45, -2.14), (34.794, 0), (38, 0)])


def machine(desk, objects):
    out = np.zeros((SECONDS*SR, 2))
    # Carry one continuous mechanical breath across the cut.
    spindle = filter_audio(cut(desk, 3.17, 4.37, .11, .09),
                           [(0,-77),(60,-20),(106,-3),(430,0),(2600,1),(9200,-8)])
    bed = np.zeros((SR*2, 2))
    place(bed, spindle, .144, -24.4, .13, -.23, .737)
    out[-SR:] += bed[:SR]
    out[:SR] += bed[SR:]

    # Slide from the left, counterweighted pin through the center,
    # light vertical contact with the rubber platter at frame 59.
    arm = cut(objects, 8.828, 9.05, .002, .045)
    surface = filter_audio(cut(desk, 5.27, 5.69, .018, .095),
                           [(0,-70),(310,-12),(800,0),(4900,2),(11000,-8)])
    rub = cut(desk, 3.47, 4.38, .08, .106)
    stop = cut(desk, 4.399, 4.578, .006, .044)
    key = cut(desk, 11.579, 11.835)
    thread = cut(objects, 5.876, 6.353, .058, .127)
    place(out, surface, .032, -16.8, -.32, .57, .605)
    place(out, rub, .036, -20.2, -.21, .39, 1.05)
    place(out, thread, .221, -15.8, -.38, .56, .692)
    place(out, stop, .977, -10, -.07, speed=.828, sync=True)
    place(out, arm, .981, -13.2, .017, speed=.64, sync=True)
    place(out, key, .984, -17.45, .028, speed=.436, sync=True)
    place(out, cut(desk, 5.713, 5.817), 1.026, -19, .06, speed=1.34, sync=True)
    # Motor catches. A faint ratchet follows the pickup as it swings in.
    place(out, spindle[::-1], .993, -21.27, .07, -.16, .72)
    ratchet = filter_audio(cut(objects, 7.994, 8.717, .102, .192),
                           [(0,-60),(104,0),(751,1),(1309,-6),(6400,-16),(14000,-29)])
    place(out, ratchet, 1.176, -25.2, .52, -.412, .811)
    place(out, thread[::-1], 1.442, -19.2, .34, -.476, .821)
    place(out, cut(desk, 5.708, 5.832), 1.85, -18.9, .173, speed=.69, sync=True)
    place(out, cut(desk, 7.177, 7.361, .004, .033), 1.96, -17.4, .06, speed=.6, sync=True)
    place(out, cut(desk, 3.45, 4.29, .106, .13), 1.895, -26, .1, -.25, .827)
    # The score already contains the release at 2.56. Put the weight
    # on the first kick and let the surface noise take it into the logo.
    place(out, cut(desk, 7.177, 7.361, .004, .033), 3., -10.7, .025, speed=.84, sync=True)
    place(out, arm, 3.006, -15.6, -.048, speed=.75, sync=True)
    place(out, key, 3.002, -19.7, speed=.42, sync=True)
    place(out, surface, 2.996, -22, -.08, .16, .68)
    place(out, thread, SECONDS - 1.194, -23.6, -.22, .32, .68)
    place(out, cut(desk,5.704,5.823), SECONDS - .79, -22, .05, speed=.73, sync=True)
    return out


def demo(desk, objects, foley):
    out = np.zeros((SECONDS*SR, 2))
    click = cut(objects, .13, .33)
    key = cut(desk, 11.58, 11.862, .004, .079)
    graphite = cut(desk, 3.56, 4.214, .058, .085)
    paper = cut(desk, 4.55, 4.971, .019, .076)
    rub = cut(desk, 5.277, 5.701, .017, .029)
    thread = cut(objects, 5.874, 6.491, .09, .111)
    # The label lifts, the bands cross and the glass bead lands.
    place(out, thread, 3.085, -18.97, -.39, .721, .879)
    place(out, graphite, 3.376, -22, -.23, .56, 1.186)
    place(out, thread[::-1], 4.609, -20, .27, -.51, .729)
    place(out, rub, 4.66, -22.7, .41, -.653, .828)
    place(out, thread, 6.55, -21.9, -.035, -.157, 1.13)
    place(out, cut(objects, 6.63, 6.718, .011, .021), 7.195, -17.4, -.21, speed=.86, sync=True)
    drop = filter_audio(cut(objects, 6.57, 6.91, .004, .053),
                        [(0, -65),(91,-15),(480,0),(1348,3),(2362,5),(7611,4),(18000,-2)])
    place(out, drop, 9.57, -9.48, -.12, .19, .728, True)
    place(out, key, 9.546, -20.1, -.08, speed=.39, sync=True)
    choose(out, foley, 5.825, 7.56, 9.825, .8, .11, .24)
    # Each counter clicks when its measured time elapses.
    flutter = filter_audio(cut(desk, 6.349, 6.505, .013, .066),
                           [(0, -42), (100, -18), (550, -3), (1500, 1), (8200, -5)])
    for j, (start, end, pan) in enumerate([(10.6, 10.90, -.32), (10.789, 12.788, .25)]):
        for i, time in enumerate(np.arange(start, end-.063, .107)):
            place(out, flutter, time, -28 + (i % 3) - j, pan, .13,
                  speed=(1.1, .99, 1.4, 1.2)[i % 4])
        place(out, click, end, -18.7, pan, speed=(1.01, .85)[j], sync=True)
        place(out, key, end+.002, -17.9, pan, speed=(1.7, 1.12)[j], sync=True)
    place(out, paper, 12.994, -24, -.15, .17, .674)
    place(out, rub, 13.104, -28, .07, -.15, .864)
    # Ledger opens and its last row becomes the network pane.
    place(out, cut(desk, 6.305, 6.98, .024, .052), 14.533, -13.4, .29, -.58, 1.20)
    for i in range(6):
        place(out, flutter, 15.01 + i*.054, -25 - i*.92, .04, -.055, 1.35+i*.11)
    place(out, graphite, 16.464, -18.5, .442, -.732, .878)
    place(out, thread, 16.646, -19.8, .207, -.45, 1.1)
    # A half-beat pickup into the initial load, then a 120 BPM Save.
    place(out, flutter, 17.36, -21, .18, -.55, .859)
    place(out, key, 17.566, -18.63, -.198, speed=1.88, sync=True)
    place(out, click, 18.50, -7.32, -.09, speed=1.03, sync=True)
    place(out, key, 18.503, -17.4, -.112, speed=1.311, sync=True)
    place(out, click, 18.61, -17, -.074, speed=1.24, sync=True)
    place(out, cut(desk, 5.71, 5.813), 19.073, -17.5, .37, speed=.99, sync=True)
    place(out, rub, 19.395, -24.1, .23, -.62, .867)
    place(out, key, 19.854, -13.7, -.28, speed=1.47, sync=True)
    # Paper recedes behind the check. The label catches the spindle.
    place(out, graphite, 20.768, -21.12, .21, -.442, 1.034)
    place(out, thread, 20.861, -19.18, -.21, .35, .76)
    place(out, key, 21.504, -20.2, -.176, speed=.85, sync=True)
    place(out, thread, 22.89, -22.18, -.21, .35, .899)
    # A mechanical tap on each cursor press. Pitch and pan vary slightly
    # between fingers, the click is anchored to the frame each time.
    close = filter_audio(key, [(0, -46), (105, -3), (270, -4), (1000, 0), (3850, 2), (12500, -8)])
    rim = cut(desk, 10.944, 11.11, .003, .027)
    for i, pitch in enumerate([.98, 1.06, 1.015, 1.11, .96, 1.049]):
        time = 23.5 + i*.5
        pan = .062 if i % 2 else -.04
        place(out, close, time, -15.4 + (i % 2)*.68, pan, speed=pitch, sync=True)
        place(out, click, time, -18.3 + (i % 2)*.65, pan, speed=pitch*1.16, sync=True)
        place(out, rim, time+.078 + (i%3)*.004, -23.5, -.076,
              speed=pitch*1.143, sync=True)
        place(out, click, time+.104, -24.8, pan, speed=1.303*pitch, sync=True)
    place(out, paper, 26.648, -22.5, .15, -.32, .811)

    # Print the two inserts and type the build flag. Put both impacts
    # on paper. The second, firmer key press launches the program.
    place(out, cut(desk, 10.478, 11.113, .017, .027), 26.636,
          -14.8, .074, -.18, 1.18)
    place(out, rub, 26.769, -21, .58, -.65, .933)
    place(out, paper, 27.014, -23.67, .49, -.22, 1.44)
    place(out, key, 27.289, -12.89, .065, speed=1.065, sync=True)
    place(out, click, 27.289, -19.3, -.03, speed=.92, sync=True)
    place(out, graphite, 27.871, -20.3, -.41, .314, .913)
    place(out, thread, 28.199, -23.96, .44, -.565, .903)
    place(out, cut(desk, 3.18, 3.95, .046, .087), 28.31, -21.1, .36, -.62, 1.05)
    place(out, cut(desk, 7.177, 7.361, .004, .033), 29.044, -12.43, -.08, speed=.792, sync=True)
    place(out, cut(objects, 8.828, 9.05, .002, .045), 29.051, -18.9, .026, speed=.698, sync=True)
    # Keep the fourteen characters of runout-records in step with the type.
    timings = (29.137,29.205,29.28,29.312,29.368,29.436,29.507,
               29.547,29.626,29.692,29.748,29.804,29.867,29.906)
    for i, stamp in enumerate(timings):
        place(out, rim, stamp, -21.42+.48*(i%3), -.061+.012*i,
              speed=(.979,1.103,1.18,1.014,1.052)[i%5], sync=True)
        if i in (0, 4, 6, 9, 13):
            place(out, key, stamp+.003, -21.12, .06, speed=1.31-i*.015, sync=True)
    place(out, close, 30.494, -9.21, .044, speed=.894, sync=True)
    place(out, click, 30.496, -15.42, -.08, speed=1.11, sync=True)
    place(out, paper, 30.569, -19.24, .188, -.316, .832)
    place(out, rub, 30.757, -24.67, -.289, .231, .796)
    place(out, click, 31.076, -22.63, -.19, speed=1.45, sync=True)
    place(out, rub, 32.661, -20.34, -.12, .27, .79)
    place(out, click, 33.239, -12.41, -.177, speed=.961, sync=True)
    choose(out, foley, 25.78, 30, 32.78, -.18, .22, .02)
    for j, t in enumerate([33.422,33.512,33.748,33.856,34.057,34.213,34.388]):
        place(out, rim, t, -17.5+(j%3), -.108+j*.029, speed=.928+.065*(j%4), sync=True)
    return out



def master():
    desk = read("room.wav")
    objects = read("foley.wav")
    score = edit_music()
    action = demo(desk, objects, mix())
    action *= level(action, [(0,0),(5,.5),(15,-.9),(17,-.2),(18.68,-.8),
                             (19.05,-.9),(20.72,-1.5),(22,-.52),
                             (23,0),(26,0),(28,-.75),(31,-1),(32,-.8),
                             (33,-.91),(34.51,-1.3),(35.01,-1.47),(36,0)])
    combined = score * db(1.15) + machine(desk, objects) + action
    # Symmetric soft knee for the hardest transients.
    knee, limit = .60, db(-1.99)
    a = np.abs(combined)
    roof = knee + (limit-knee)*np.tanh((a-knee)/(limit-knee))
    return np.where(a>knee,np.sign(combined)*roof,combined)


def under_narration(audio):
    """Ride the final stereo pair under a read, without adding a voice."""
    # Seconds, gain in dB. Stay low across short pauses between phrases
    # rather than pumping up to full volume. Ease off less during typing.
    # The meter's six taps and the closing Return have full-level windows.
    points = [
        (0, 0), (3.19, 0), (3.52, -5.2), (9.17, -5.2), (9.465, 0),
        (9.725, 0), (10.075, -5.2), (15.21, -5.2), (15.85, -2.1),
        (16.67, -2.1), (17.02, -5.24), (20.81, -5.24), (21.154, -1.32),
        (21.57, -5.07), (23.125, -5.07), (23.434, 0),
        (26.076, 0), (26.217, -4.8), (26.89, -4.8), (27.144, 0),
        (27.397, 0), (27.713, -4.8), (29.932, -4.8), (30.33, 0),
        (30.654, 0), (30.883, -4.87), (32.35, -4.87), (32.627, -.77),
        (32.972, -.77), (33.242, -4.39), (35.415, -4.39),
        (35.584, -2.8), (35.773, 0), (38, 0),
    ]
    level = np.ones(len(audio))
    for (t0, a), (t1, b) in zip(points, points[1:]):
        start, end = round(t0*SR), round(t1*SR)
        if start==end: continue
        p = np.arange(end-start) / (end-start)
        level[start:end] = db(a + (b-a)*p*p*(3 - 2*p))
    return audio * level[:, None]



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", help="48 kHz stereo PCM16 WAV output path")
    parser.add_argument("--under", action="store_true", help="Leave space for spoken lines")
    args = parser.parse_args()
    result = master()
    if args.under:
        result = under_narration(result)
    if result.shape != (SECONDS*SR, 2) or not 0 < peak(result) < db(-1.5):
        raise ValueError("Verify mix duration and peak level")
    with wave.open(args.output, "wb") as output:
        output.setparams((2, 2, SR, 0, "NONE", "NONE"))
        output.writeframes(np.rint(result*32768).astype("<i2").tobytes())
    print("Seconds", len(result)/SR, "peak dBFS", round(20*np.log10(peak(result)), 2))
