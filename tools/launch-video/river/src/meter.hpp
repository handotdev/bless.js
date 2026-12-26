#pragma once
namespace RecordShop {
using measure::Step;

void caption(Draw &d, const Dial &vinyl) {
  F t = d.t;
  F on = ride(26.234, 27.401, t), off = glide(31.18, 31.91, t);
  F a = s(26.37, 26.861, t) * (1 - s(31.17, 31.681, t));
  if (a < .001)
    return;
  F left = vinyl.left, width = vinyl.width, heading = vinyl.head;
  F widthCode = T ? 56 : 52;
  d.save();
  d.move((1 - on) * (T ? 0 : 76), (Q ? 61 : 112) * (1 - on) - off * (Q ? 67 : T ? 206 : 152));
  // Pass the accent from the phrase to the actual React component.
  const F focus = s(26.94, 27.46, t);
  const U titleInk = tint(blush, porcelain, focus);
  if (T) {
    const auto &text = letters("Hydrate only what you need.", 0, -.055);
    const F scale = width / text.bounds.size.width;
    const F base = heading - CGRectGetMidY(text.bounds) * scale;
    F x = left - text.bounds.origin.x * scale;
    x += span(d, "Hydrate only ", x, base, 1000 * scale, porcelain, a, 0, -.055);
    span(d, "what you need.", x, base, 1000 * scale, titleInk, a, 0, -.055);
  } else {
    const F size = min(102., width / d.measure("what you need.", 1.));
    d.txt("Hydrate only", left, heading, size, porcelain, a, 0, -.055, 0);
    d.txt("what you need.", left, heading + size * 1.08, size, titleInk, a, 0, -.055, 0);
  }
  F baseline = vinyl.code;
  F opacity = a * s(26.62, 27.038, t);
  F gap = letters("<aside>", 2, -.02).adv * widthCode / 1000;
  F meter = letters("<Meter />", 2, -.02).adv * widthCode / 1000;
  F delay = ride(26.62, 27.384, t);
  F accent = knock(t);
  baseline += 23 * (1 - delay);
  F x = left;
  d.box(left + gap - widthCode * .07, baseline - widthCode * .905, meter + widthCode * .14,
        widthCode * 1.16, 8, blush, opacity * focus * (.12 + .14 * accent));
  x += span(d, "<aside>", x, baseline, widthCode, muted, opacity, 2, -.02);
  x += span(d, "<Meter />", x, baseline, widthCode, tint(muted, blush, focus), opacity, 2, -.02);
  span(d, "</aside>", x, baseline, widthCode, muted, opacity, 2, -.02);
  d.restore();
}

// The Save confirmation becomes the label on the record. Both use the
// same centre and camera path. No second browser or editor is introduced.
void playRecord(Draw &d, F seconds, const Dial &v) {
  Step page(seconds);
  F t = d.t;
  F k = glide(Step::handoff, 21.78, seconds);
  F x0 = page.bx + Step::pinX * page.scale;
  F y0 = page.by + Step::pinY * page.scale;
  F x = mix(x0, v.x, k);
  F y = mix(y0, v.y, k) - (T ? 30 : 51) * sin(k * PI);
  F radius = mix(24. * page.scale, v.radius, k);
  F rim = glide(21.132, 22.558, seconds);
  if (k > .001)
    dial(d, x, y, radius, platterAngle(t), k, rim);
  if (k < .999) {
    F done = s(20.983, 21.296, seconds);
    F label = radius * mix(1., .338, s(20.838, 21.19, seconds));
    measure::badge(d, x, y, label, 1. - done);
  }
}

void pulseControls(Draw &d, const Dial &v) {
  F t = d.t;
  F on = ride(26.745, 27.657, t);
  F off = glide(31.18, 31.91, t);
  F k = s(26.792, 27.317, t) * (1. - off);
  if (k < .001) return;
  F left = v.left, bottom = v.controls;
  F pressure = knock(t);
  d.save();
  d.move(0, (1 - on) * 69 + off * (Q ? 79 : T ? 113 : -111));
  d.alpha(k);
  CGContextBeginTransparencyLayer(d.c, nullptr);
  trace(d, left, v.traceY, v.width, v.traceH, 1.);
  F lock = ride(firstTap + beat, firstTap + beat + .29, t);
  d.save();
  d.clip(left - 25, bottom - 90, 316, 184);
  if (lock < 1) {
    F first = s(firstTap, firstTap + .16, t);
    for (int j = 0; j < 3; j++)
      d.dot(left + 29 + 76 * j, bottom + 142 * lock, 13,
            j == 0 ? tint(muted, blush, first) : muted, 1 - lock);
  }
  F num = Q ? 141 : T ? 151 : 145;
  d.txt("120", left, bottom - 122 * (1 - lock), num, porcelain, lock, 0, -.091, 0, 247);
  d.restore();
  d.mono("BPM", left + 266, bottom + 24, T ? 48 : 44, muted, 1., 0);
  F bw = T ? 381 : 365, bh = Q ? 112 : T ? 119 : 116;
  F xBtn = left + v.width - bw * .5;
  d.save();
  d.move(xBtn, bottom);
  d.scale(1. - .066 * pressure);
  d.box(-bw * .5, -bh * .5, bw, bh, bh * .5, tint(blush, porcelain, pressure * .6));
  d.txt("Tap the beat", 0, 0, T ? 49 : 47, aubergine, 1., 0, -.043, .5, bw * .8);
  d.restore();
  tapCursor(d, xBtn + bw * .28, bottom + bh * .19, 1.);
  CGContextEndTransparencyLayer(d.c);
  d.restore();
}

void liveMeter(Draw &d, F seconds) {
  const Dial vinyl;
  const F local = d.t;
  if (seconds < Step::gone)
    measure::delivery(d, seconds);
  d.t = local;
  if (d.t < 31.239)
    playRecord(d, seconds, vinyl);
  caption(d, vinyl);
  pulseControls(d, vinyl);
}
} // namespace RecordShop
