#pragma once
// Vessel's two official color pairs, as defined in docs/vessel-logo.svg.
constexpr U blush = 0xff7789, porcelain = 0xfff7f5;
constexpr U wine = 0xab0730, aubergine = 0x32111e;
constexpr U night = 0x170d14, muted = 0xc4adb0, paper = 0xfff9f1, plum = 0x75515a;
F glide(F a, F b, F t) {
  F p = u(a, b, t);
  return p * p * p * (10 - 15 * p + 6 * p * p);
}
F ride(F a, F b, F t) {
  F p = u(a, b, t);
  return 1 - pow(1 - p, 4) * (1 + 4 * p);
}
F span(Draw &d, string str, F x, F base, F size, U color, F a = 1, int face = 1, F tr = -.049) {
  if (str.size() == 0)
    return 0;
  auto w = d.typepath(str, x, base, size, face, tr, 0, 10000, true);
  d.fill(color, a);
  return w;
}
void liftText(Draw &d, string str, F x, F base, F size, U col, F when, F a = 1, int face = 1,
              F tr = -.049) {
  F r = ride(when, when + .67, d.t);
  if (r < .0001 || a < .0001)
    return;
  span(d, str, x, base + size * .224 * (1 - r), size, col, a * s(when, when + .42, d.t), face, tr);
}
void blackPaper(Draw &d) {
  d.base(night);
  d.haze(d.x, d.y + 80, 1220, 850, 0x371525, .39);
  d.haze(-117, H * .04, 1120, 1090, 0x41202a, .23);
}
// The frayed edge of a line drawn in one pass, without a geometric end cap.
void pencil(Draw &d, F l, F x2, F y, F reveal, F straight, U c, F alpha) {
  if (reveal < .0001 || alpha < .001)
    return;
  F width = x2 - l;
  for (int w = 0; w < 5; w++) {
    F a = w * .057 - .10;
    int n = max(1, int(110 * reveal));
    for (int k = 0; k <= n; k++) {
      F q = k * reveal / n;
      F shift = (1 - straight) * (5.1 + 1.5 * w - 11 * sin(.30 + PI * .87 * q) +
                                  1.43 * cos(7 * q + .6) + .53 * sin(16 * q + w));
      F x = l + width * q + a;
      F b = y + shift + (1 - straight) * (.7 * rnd(k + 56 * w) + .31 * cos(q * 40));
      if (k)
        d.to(x, b);
      else
        d.begin(x, b);
    }
    d.stroke(c, w == 0 ? 2.45 : 1.85, alpha * (w == 0 ? .94 : .61) * (w ? 1 - straight : 1));
  }
}
void branding(Draw &d) {
  F t = d.t, x = d.x, y = d.y;
  F settle = e(3.015, 3.64, t), q = glide(3.55, 4.38, t);

  F a = 1 - s(6.63, 7.18, t);
  F fs = T ? 122 : 144;
  F lhs = T ? 98 : 212;
  F first = T ? 648 : 383;
  F side = T ? 106 : 126;
  F typeWidth = fs * 2.918;
  F gutter = fs * .233;
  // Match the existing signed-distance logo & word transforms at frame 179.
  F ov = (T ? 695. : 635.) * .935 * (1 - (T ? .122 : .226) - .025 * e(1.70, 3.30, 179 / 60.));
  F by = y - (T ? 147 : 113);
  F ow = T ? 584 : 517;
  F nameY = by + ov * .444 + (T ? 83 : 64) + ow * .126;
  auto mb = CGPathGetPathBoundingBox(logo), wb = CGPathGetPathBoundingBox(word);
  F x0 = x + (CGRectGetMidX(mb) - 130) * ov / 260, y0 = by + (CGRectGetMidY(mb) - 120) * ov / 260;
  F x1 = x + (CGRectGetMidX(wb) - 298) * ow / 587, y1 = nameY + (CGRectGetMidY(wb) + 71) * ow / 587;
  F mw = ov * mb.size.width / 260, ww = ow * wb.size.width / 587;
  F tx = lhs + side + gutter;
  // A small overlap in the two moves opens a corridor for the wordmark.
  F qm = glide(3.52, 4.35, t);
  F nextY = first - fs * .357;
  F mx = mix(x0, lhs + side * .5, qm);
  F my = mix(y0, nextY, qm) - sin(qm * PI) * (T ? 88 : 106);
  F wx = mix(x1, tx + typeWidth * .5, q);
  F wy = mix(y1, nextY, q) + sin(q * PI) * (T ? 12 : 4);
  F line = first + fs * 1.036;
  F small = T ? 76 : 78;
  F sub = T ? first + fs * 3.37 : first + fs * 2.175;
  F last = T ? sub + small * 1.21 : sub;
  F dx = lhs + d.measure(T ? "written in " : "with a native server written in ", small, 1, -.044) +
         small * .245;
  F dw = d.measure("Blood.", small, 0, -.047);
  if (a > .001) {
    d.save();
    d.move(0, -(last + 23 - (T ? 482 : 234)) * glide(6.54, 7.42, t));
    d.mark(mx, my, mix(mw, side, qm), blush, a);
    d.fit(word, wx, wy, mix(ww, typeWidth, q));
    d.fill(porcelain, a);
    F after = tx + typeWidth + fs * .225;
    liftText(d, "is the", after, first, fs, porcelain, 4.17, a);
    if (T) {
      liftText(d, "fastest React", lhs - 4, line, fs, porcelain, 4.33, a);
      liftText(d, "framework,", lhs - 4, line + fs * 1.035, fs, porcelain, 4.54, a);
      liftText(d, "with a native server", lhs, sub, small, muted, 4.92, a, 1, -.044);
      liftText(d, "written in", lhs, last, small, muted, 5.24, a, 1, -.044);
    } else {
      F after2 = after + letters("is the ", 1, -.049).adv * fs / 1000;
      liftText(d, "fastest", after2, first, fs, porcelain, 4.29, a);
      liftText(d, "React framework,", lhs - 5, line, fs, porcelain, 4.46, a);
      liftText(d, "with a native server written in", lhs, sub, small, muted, 4.97, a, 1, -.044);
    }
    liftText(d, "Blood.", dx, last, small, blush, 5.50, a, 0, -.047);
    d.restore();
  }
  if (t < 3.64)
    d.photo(joinFrame, 0, 0, W, H, 1 - settle);
  F left = T ? 104 : 196, top = T ? 482 : 234;
  F rule = glide(6.54, 7.42, t);
  pencil(d, mix(dx - 5, left, rule), mix(dx + dw + 6, W - left, rule), mix(last + 23, top, rule),
         s(6.063, 6.506, t), rule, blush, 1);
}
void proof(Draw &d) {
  F t = d.t, L = T ? 104 : 196, R = W - L, top = T ? 482 : 234;
  F rise = ride(6.91, 7.83, t);
  F px = T ? L : 914;
  F size = T ? 268 : 253;
  F valY = top + (T ? 192 : 199);
  F a = s(6.935, 7.46, t);
  d.save();
  d.move(0, (1 - rise) * 126);
  d.txt("95%", L - 8, valY, size, blush, a, 1, -.085, 0, T ? 835 : 645);
  if (T) {
    d.txt("lower median", L, valY + 199, 91, porcelain, a, 1, -.056, 0, 857);
    d.txt("response time", L, valY + 293, 91, porcelain, a, 1, -.056, 0, 857);
  } else {
    d.txt("lower median", L, valY + 178, 78, porcelain, a, 1, -.052, 0);
    d.txt("response time", L, valY + 259, 78, porcelain, a, 1, -.052, 0);
  }
  d.restore();
  F foot = T ? 1498 : 837;
  F yy = T ? 1160 : 483;
  for (int j = 0; j < 2; j++) {
    F py = yy + (T ? 177 : 202) * j;
    F delay = j * .147, fade = s(7.12 + delay, 7.57 + delay, t),
      progress = s(7.41 + delay, 7.41 + delay + (j ? 1.0 : .31), t);
    F ratio = j ? 1 : .6895 / 15.26662;
    F dist = (R - px) * progress * ratio;
    F f = T ? 43 : 46;
    d.save();
    d.move(0, 42 * (1 - fade));
    if (!j)
      d.mark(px + 20, py - 72, 42, blush, fade);
    d.txt(j ? "Next.js App Router" : "Vessel", px + (j ? 0 : 57), py - 72, f, porcelain, fade, 1,
          -.045, 0, 510);
    d.txt(j ? "15.27 ms" : "0.69 ms", R, py - 72, f + 1, j ? porcelain : blush, fade, 0, -.035, 1);
    d.rect(px, py - 6, R - px, 2, muted, fade * .34);
    if (dist > 0) {
      d.rect(px, py - 25, dist, 40, j ? 0xb89ba4 : blush, 1);
      if (j) {
        d.save();
        d.clip(px, py - 25, dist, 40);
        for (int i = 0; i < dist + 34; i += 8)
          d.line(px + i, py - 25, px + i - 22, py + 18, night, 1.9, .73);
        d.restore();
      }
    }
    for (int i = 0; i <= 40; i++)
      d.rect(px + (R - px) * i / 40, py + 23, 1.2, i % 10 ? 5 : 14, muted, .59 * fade);
    d.restore();
  }
  F b = s(7.31, 7.73, t);
  d.line(L, foot - 59, R, foot - 59, muted, 1.2, .46 * b);
  if (T) {
    d.mono("Fresh HTML  /  32 concurrent clients", L, foot, 31, muted, b, 0);
    d.mono("Vessel standalone  ·  Linux ARM64", L, foot + 47, 31, muted, b, 0);
  } else {
    d.mono("Fresh HTML  /  32 concurrent clients", L, foot, 30, muted, b, 0);
    d.mono("Vessel standalone  ·  Linux ARM64", R, foot, 30, muted, b, 1);
  }
}
void pageOne(Draw &d) {
  F t = d.t;
  blackPaper(d);
  d.save();
  d.move(0, -150 * e(9.37, 10.29, t));
  branding(d);
  if (t >= 6.95)
    proof(d);
  d.restore();
}
