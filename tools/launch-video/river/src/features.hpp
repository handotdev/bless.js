#pragma once

// Isolated control shown in the shop. See examples/runout-records/app/tempo/page.tsx.

CGImageRef shippedPage;
void packRecord(Draw &d, F sec);
void featureAssets() {
  meltSleeve = img("media/melt-index.png");
  shippedPage = img("media/runout.png");
}

namespace RecordShop {
constexpr F firstTap = 28.5, beat = .5, lastTap = 31.;
constexpr F pickupAngle = 9.0 * .61 + .18 + 1.78;

// The confirmed record on the native page spins up here. Keep its
// final positions shared with the sleeve that takes it away.
struct Dial {
  F x = T ? 540 : 505;
  F y = Q ? 478 : T ? 828 : 542;
  F radius = Q ? 181 : T ? 244 : 309;
  F left = T ? 100 : 930, width = T ? 880 : 810;
  F head = Q ? 92 : T ? 327 : 249;
  F code = Q ? 193 : T ? 440 : 493;
  F traceY = Q ? 788 : T ? 1250 : 621;
  F traceH = Q ? 56 : T ? 85 : 76;
  F controls = Q ? 948 : T ? 1460 : 799;
};
// Integrate a smooth speed ramp, reaching 33 1/3 rpm on the label.
F platterAngle(F t) {
  constexpr F rampDuration = 1.14;
  F age = t - 26.;
  F q = sat(age / rampDuration);
  F fullSpeedTime = rampDuration * q * q * q * (1. - .5 * q) + max(0., age - rampDuration);
  return pickupAngle + .61 * age + (tau / 1.8 - .61) * fullSpeedTime;
}

F knock(F t) {
  if (t < firstTap - .13 || t > lastTap + .32)
    return 0;
  F age = t - firstTap - beat * clamp(round((t - firstTap) / beat), 0., 5.);
  return g(age / (age < 0 ? .036 : .085));
}

// Each tap pushes a wave through the 240 graduations around the vinyl.
void dial(Draw &d, F x, F y, F r, F angle, F open, F visible) {
  d.save();
  d.move(x, y);
  const F t = d.t;
  const F pulse = knock(t);
  if (visible > .001) {
    for (int b = 0; b < 6; b++) {
      F phase = (t - firstTap - b * beat) / .8;
      if (phase < 0 || phase >= 1)
        continue;
      d.circle(0, 0, r + 88 * sqrt(phase + .0001));
      d.stroke(blush, 3.7 - 2.25 * phase, .65 * sq(1 - phase) * visible);
    }
    // An outer wall of cut metal, sectioned every tenth notch.
    for (int j = 0; j < 240; j++) {
      F a = tau * j / 240 - PI * .5;
      F rise = visible * s(0, .24, visible * 1.24 - F(j) / 240);
      if (rise < .001)
        continue;
      F l = 0;
      for (int b = 0; b < 6; b++) {
        F f = t - firstTap - b * beat;
        if (f < 0 || f > 1.26)
          continue;
        F q = F(min(j, 240 - j)) / 120;
        l += s(0., .026, f) * g((q - f * 1.6) / .16) * (1 - f * .76);
      }
      F width = j % 10 ? 2.05 : 3.45;
      F length = (j % 10 ? 10 : 22) + l * (24 + 23 * (.25 + .75 * sq(sin(7 * a)))) * (Q ? .76 : 1.);
      F inner = r + 17;
      F outer = inner + length * rise + 3.2 * pulse;
      d.line(inner * cos(a), inner * sin(a), outer * cos(a), outer * sin(a),
             tint(j % 10 ? 0x9d858c : 0xe3cdc8, blush, l * 2), width,
             rise * min(1., (j % 10 ? .48 : .82) + 2 * l));
    }
  }
  groove(d, 0, 0, r, angle, open, false);
  if (visible > .001) {
    F size = 12 * visible;
    d.radial(0, 1, size, size,
             {{0, 0xf0ece4}, {.34, 0xbdb3ac}, {.8, 0x706369}, {.94, 0x372733}, {1, 0x110e14}});
    d.dot(-.29 * size, -.32 * size, .25 * size, 0xffffff, .68 * visible);
  }
  d.restore();
}

// A fast attack and a decaying oscillation distinguish each hit. The play
// head stays in one place while its history rolls away to the left.
void trace(Draw &d, F x, F y, F w, F height, F alpha) {
  F t = d.t, head = x + w * .84;
  d.save();
  d.clip(x, y - height * 1.27, w, height * 2.54);
  for (int j = 0; j <= 40; j++) {
    F m = x + j * w / 40., size = j % 5 == 0 ? 8 : 3;
    d.line(m, y + height + 6, m, y + height + 6 - size, muted, 1.55, .46 * alpha);
  }
  d.line(x, y, x + w, y, muted, 1.5, .38 * alpha);
  for (int j = 0; j <= 5; j++) {
    F age = t - firstTap - j * beat;
    if (age < -.02 || age > 2.32)
      continue;
    F bx = head - age * w * .45;
    F op = s(-.02, .022, age) * s(2.21, 1.73, age) * alpha;
    F amplitude = height * (.87 + .13 * sin(4.42 * j));
    for (int i = -22; i <= 111; i++) {
      F a = i / 84.;
      F val = sin(a * 14.5) * g((a - .13) / .254) + .26 * sin(a * 32.) * g((a - .201) / .32) +
              .06 * sin(a * 73.) * g((a - .32) / .44);
      F px = bx - a * w * .125;
      if (i == -22)
        d.begin(px, y - amplitude * val);
      else
        d.to(px, y - amplitude * val);
    }
    d.stroke(blush, T ? 5 : 4, op);
  }
  F k = knock(t);
  d.line(head, y - height * .85, head, y + height * .86, blush, 1.8, .38 * alpha);
  d.dot(head, y, 6 + 4 * k, porcelain, alpha);
  d.restore();
}

void tapCursor(Draw &d, F x, F y, F show) {
  F t = d.t, enter = ride(27.55, 28.44, t), leave = glide(31.17, 31.7, t);
  F k = show * s(27.54, 27.96, t) * (1 - leave);
  if (k < .001)
    return;
  F p = knock(t);
  d.save();
  d.alpha(k);
  d.move(x + 192 * (1 - enter) + 139 * leave + 6 * sin((t - firstTap) * 4),
         y + 213 * (1 - enter) + 174 * leave - 20 * sin(enter * PI) + 6 * p);
  d.turn(-.235 + .12 * (1 - enter));
  d.scale(1 - .115 * p);
  for (int i = 0; i < 2; i++) {
    d.begin(0, 0);
    for (Pt edge : {Pt{1, 54}, Pt{15, 40}, Pt{24, 60}, Pt{34, 56}, Pt{25, 36}, Pt{45, 36}})
      d.to(edge.x, edge.y);
    d.close();
    if (!i)
      d.stroke(night, 7);
    else
      d.fill(porcelain);
  }
  d.restore();
}

} // namespace RecordShop
#include "meter.hpp"

void features(Draw &d, F sec) {
  using namespace RecordShop;
  // Preserve the pickup clock and the six taps from 23.50 through 26.00.
  d.t = sec + 5.;
  if (sec < measure::Step::gone) {
    blackPaper(d);
    d.save();
    d.alpha(s(measure::Step::handoff, measure::Step::gone, sec));
    sheet(d);
    d.restore();
  } else {
    sheet(d);
  }
  if (sec < 26.93)
    liveMeter(d, sec);
  if (sec >= 26.239)
    packRecord(d, sec);
}
