"""Rebuild the 30-second instrumental mix with Python 3 and NumPy.
Source material from Sound: score, foley and the existing River Flight effects.
No voice track. Change the timecodes below for small picture edits.
"""
from pathlib import Path
import sys
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "media"
SR = 48000
N = 30 * SR
rng = np.random.default_rng(594)

def read(name):
    with wave.open(str(ROOT / name), "rb") as src:
        assert (src.getnchannels(), src.getsampwidth(), src.getframerate()) == (2, 2, SR)
        return np.frombuffer(src.readframes(src.getnframes()), dtype="<i2").reshape(-1,2) / 32768.

def save(name, x):
    assert x.shape == (N,2) and np.max(abs(x)) < 1.
    with wave.open(str(ROOT / name), "wb") as output:
        output.setparams((2, 2, SR, N, "NONE", "NONE"))
        output.writeframes(np.rint(x * 32767).astype("<i2").tobytes())

def gain(db):
    return 10.**(db/20.)

def level(x):
    return 20*np.log10(max(abs(x).max(),1e-9))

def eq(x, pairs):
    n = 8192
    y = np.pad(x,((n,n),(0,0)))
    f = np.fft.rfftfreq(len(y),1/SR)
    h = gain(np.interp(f, *zip(*pairs)))
    return np.fft.irfft(np.fft.rfft(y,axis=0)*h[:,None],axis=0)[n:-n]

def sec(x):
    return int(round(x*SR))

def cut(x,a,b):
    return x[sec(a):sec(b)]

def env(t,a,b):
    u = np.clip((t-a)/(b-a), 0., 1.)
    return u*u*(3.-2.*u)

def trim(x,fadein=.003,fadeout=.035):
    t = np.arange(len(x))/SR
    end = len(x)/SR
    return x * (env(t,0,fadein) * env(t,end,end-fadeout))[:,None]

def stretch(x, speed):
    k = np.arange(len(x))
    q = np.arange(0,len(x), abs(speed))
    if speed<0: q=q[::-1]
    return np.column_stack([np.interp(q,k,c) for c in x.T])

def layer(track, start, clip, db=0., pan=0., travel=0.):
    p = np.clip(pan+travel*env(np.linspace(0.,1.,len(clip)),.12,.88),-.95,.95)
    shaped = clip * gain(db) * np.sqrt(np.column_stack((1.-p,1.+p)))
    a = sec(start)
    n = min(N-a,len(shaped))
    if n>0: track[max(0,a):a+n] += shaped[max(0,-a):n]

def room(x, duration, predelay, bottom, top):
    # Diffuse, decorrelated reflections. Only the source clip excites the room.
    impulse = np.zeros((sec(duration),2))
    for ch in [0,1]:
        t = np.arange(len(impulse))/SR
        impulse[:,ch] = rng.normal(size=len(t)) * env(t,predelay,predelay+.018)*np.exp(-6.*t/duration)
        impulse[:,ch] /= np.linalg.norm(impulse[:,ch])
    n=1<<(len(x)+len(impulse)-1).bit_length()
    y=np.fft.irfft(np.fft.rfft(x,n=n,axis=0)*np.fft.rfft(impulse,n=n,axis=0),axis=0)
    return eq(y[:len(x)+len(impulse)],[(0,-55),(bottom*.5,-23),(bottom,0),(top,-1),(top*2,-25),(22000,-55)])

score = read("score.wav")
flight = read("flight.wav")
foley = read("foley.wav")
time = np.arange(N)/SR
music = np.zeros_like(score)
fx = np.zeros_like(score)
assert len(time)==len(score)

# Keep the original 120 bpm accents, but move the last chord to the Return key.
layer(music,0,trim(cut(score,0,26.974),.001,.017))
motif = trim(cut(score,26.009,26.968),.025,.031)
layer(music,26.008,motif,5.)
layer(music,26.389,motif[:,::-1],-3.7,-.23,.55)
layer(music,26.768,motif,-7.8,.42,-.63)
layer(music,26.03,room(motif,1.76,.032,350,4400),-2.)
resolution = trim(cut(score,26.965,28.55),.012,.46)
layer(music,28.615,resolution,.4)
# Firm center on small screens. Preserve the stereo field above the kick.
mid = music.mean(axis=1)[:,None]
side = (music[:,0:1]-music[:,1:2])*.5
mid = eq(mid,[(0,-55),(18,-20),(30,-2.5),(54,-1),(93,0),(148,1),(315,.5),(830,1.4),(2300,1.9),(6200,2.3),(11200,2.),(18500,-2.)])
side = eq(side,[(0,-55),(39,-25),(63,-13),(92,-7),(140,-4.4),(190,-2.),(380,-1.),(990,0.),(3100,.9),(6900,1.5),(12000,1.),(18700,-3.)])
music = np.concatenate((mid+side,mid-side),axis=1)
# Cue automation leaves room for high speed passes, clicks, and negative space.
vol = np.interp(time,[0,.8,1.53,1.70,2.13,2.79,3,5,7,9.51,9.93,10.,11.51,11.67,11.94,12.64,13.05,14.9,15.3,17.92,18.,18.32,19,20.6,21.43,21.53,22.14,22.96,23.,25.2,25.92,26.,26.12,27.,28.63,28.68,29.49,29.97],
                [-1.9,-2.1,-2.6,-2.4,-.9,-.8,.1,.2,.35,.0,-2.7,.3,.2,-1.4,-.6,-.2,-.3,0,.35,.2,-1.,0.,-.3,-.4,-2.2,-2.5,.3,-1.,-.55,-.55,-1.8,-3.,1.5,2.,1.6,1.2,.9,-16])
music *= gain(vol[:,None])

# Source palette. Peak targets refer to the individual pre-master layers.
air = trim(cut(foley,5.695,6.362),.02,.126)
click = trim(cut(foley,.132,.316),.002,.017)
snap = trim(cut(foley,8.805,9.115),.004,.025)
water = trim(cut(foley,6.369,7.23),.046,.056)
glass = trim(cut(foley,7.445,8.803),.014,.064)
run = trim(cut(flight,.13,1.56),.12,.125)
punch = trim(cut(flight,1.59,2.58),.059,.085)
hush = eq(run,[(0,-48),(50,-4),(185,-1),(420,-2),(1200,-11),(3800,-18),(14500,-24)])
edge = eq(run,[(0,-85),(180,-48),(550,-22),(1700,-8),(5800,2),(14500,1),(22000,-15)])
latch = eq(snap,[(0,-45),(55,-2),(300,-2),(1000,2),(2200,4),(5200,1),(13000,-4)])
ping = trim(cut(foley,6.654,6.732),.006,.018)
keybody = eq(trim(cut(snap,.035,.103),.006,.022),[(0,-65),(130,-18),(300,-2),(500,1),(1900,2),(4400,-3),(8400,-9)])

def cue(clip, hit, peak, speed=1., pan=0., travel=0., echo=0.):
    x=stretch(clip,speed)
    stamp=hit-np.argmax(np.max(abs(x),axis=1))/SR
    amp=peak-level(x)
    layer(fx,stamp,x,amp,pan,travel)
    if echo:
        wash=room(x,.95,.026,190,3950)
        layer(fx,stamp,wash,amp+echo,-pan*.5)

def swirl(hit, peak, speed=1., direction=1.):
    cue(air,hit,peak,speed,-.63*direction,1.26*direction)
    cue(air,hit+.036,peak-4.,-.77*speed,.44*direction,-.88*direction)

def press(at, scale=0., pan=.04):
    cue(click,at,-9.6+scale,.88,pan)
    cue(keybody,at+.004,-17.+scale,1.42,pan)
    cue(click,at+.084,-16.2+scale,1.17,pan)
    cue(ping,at+.119,-21.+scale,1.98,pan*.7,0.,-11.)

def typing(begin,end,offset):
    # Vary travel, pitch, double taps and spring return from a single key sample.
    now=begin
    while now<end:
        speed=rng.uniform(.8,1.27)
        level_db=offset+rng.uniform(-20.,-13.)
        pan=rng.uniform(-.24,.24)
        cue(keybody,now,level_db-1.4,1.75*speed,pan)
        cue(click,now+rng.uniform(.0005,.005),level_db-2.,.63*speed,pan)
        cue(click,now+rng.uniform(.02,.037),level_db-10.,.83*speed,pan)
        now+=rng.uniform(.033,.079)+(rng.uniform(.048,.092) if rng.uniform()<.135 else 0.)

# Open in the middle of the river bend, with the approved FX.
layer(fx,0,flight,-4.9)
swirl(3.138,-13.6,1.08)
cue(edge,3.212,-16.,1.23,-.25,.55)
cue(punch,3.202,-13.8,.77,.0,.0,-11.)
# Blood, then streaks.
swirl(4.924,-17.,.91,-1.)
cue(water,5.23,-13.,.55,.49,-.75,-7.5)
cue(air,5.138,-17.3,-1.24,.51,-.96)
glint = trim(cut(glass,.153,.286),.010,.013)
cue(glint,5.34,-18.,1.28,-.31,0.,-5.)
cue(glint,6.06,-17.,1.11,.22,0.,-6.)
cue(glass,6.975,-21.,-1.75,-.5,.93)
swirl(7.012,-14.1,1.35)
cue(hush,7.06,-16.,1.,-.49,1.)
cue(air,7.872,-17.,.65,-.88,1.71)
cue(click,7.416,-14.,.71)
cue(ping,8.51,-17.,2.35,.25,0.,-10.)
# One clean breath on the 0 B reveal and a native Save.
swirl(9.953,-15.8,1.56,-1.)
cue(punch,10.,-16.2,.9,.0,.0,-8.5)
press(11.703,1.15)
# Pull back through a field of benchmark traces, dive into the code.
cue(air,12.989,-15.7,.97,.48,-.88)
glaze = eq(glass,[(0,-60),(500,-30),(1400,-20),(4000,-1),(11000,2),(16000,-9)])
cue(glaze,13.133,-20.,-1.3,.71,-1.4,-5.)
cue(air,13.148,-15.6,-.7,-.33,.88)
swirl(15.,-14.2,1.34,-1.)
cue(edge,15.01,-18.,-1.69,.33,-.77)
typing(16.259,16.81,-1.5)
typing(17.064,17.53,-2.)
press(18.,.7)
# The file vortex and the lock.
cue(hush,19.05,-14.9,-.63,.6,-1.22)
cue(glaze,19.235,-18.2,.57,-.76,1.52,-13.)
swirl(19.46,-16.9,.75)
cue(glaze,20.03,-18.7,-1.14,.66,-1.32)
swirl(20.28,-15.2,1.12,-1.)
cue(glaze,20.82,-19.,1.37,-.58,1.08,-10.)
swirl(21.,-16.5,1.42)
cue(air,21.37,-13.7,1.56,.35,-.74)
cue(latch,21.502,-6.85,.86,0.,0.,-6.7)
heavy = eq(latch, [(0,-40),(110,3),(280,1),(460,-3),(1150,-15),(14000,-35)])
cue(heavy,21.527,-12.3,.46,.0,.0,-10.)
cue(latch,21.507,-10.3,1.31)
cue(punch,21.507,-14.,.84)
# Return to light and launch.
cue(hush,22.905,-13.9,-.90)
cue(edge,23.037,-15.8,1.28,-.57,1.12,-9.)
swirl(22.985,-13.9,.88)
cue(punch,23.039,-12.2,.67,.0,.0,-8.5)
cue(heavy,23.035,-13.,.45,.0,.0,-7.)
cue(air,24.16,-17.7,-.52,-.8,1.53)
# The agent prompt, then Return. Two short natural pauses in the typing.
cue(air,25.868,-21.,1.44,.46,-.77)
typing(26.559,27.016,-.35)
typing(27.129,27.532,-.5)
typing(27.651,28.122,-.85)
cue(click,28.647,-11.,.72)
cue(latch,28.65,-11.3,1.40,0.,0.,-11.)
cue(keybody,28.65,-12.1,1.)
cue(click,28.79,-18.,.91)

# Gentle soft knee on the occasional percussion peak, ending in silence.
master = music + fx
master *= gain(1.2)
knee,headroom=.695,.156
master = np.sign(master)*(np.minimum(abs(master),knee) + headroom*np.tanh(np.maximum(abs(master)-knee,0.)/headroom))
master = trim(master,.001, .44)
print("Seconds",len(master)/SR,"peak dBFS",round(level(master),2),"RMS dBFS",round(10*np.log10((master**2).mean()),2))
save(Path(sys.argv[1]).resolve(),master)
