#pragma once

// The two stylized catalogs illustrate median HTML response time.
// The time bars use the two measured medians on the same linear scale.
namespace measure {
struct Chart {
  F L = Q ? 70 : T ? 88 : 230, R = W - L, M = T ? 663 : 1117, top = Q ? 162 : T ? 458 : 196, dy = Q ? 126 : T ? 146 : 108,
    fs = Q ? 43 : T ? 38 : 47;
  F row(int n) const { return top + dy * (n + .5); }
};
F pan(F sec) { return e(14.426, 15.137, sec); }
void evidence(Draw &d, F t) {
  if (t < 10.296 || t > 16.651)
    return;
  Chart chart;
  F p = pan(t);
  F a = s(10.299, 10.712, t) * (1. - s(16.35, 16.636, t));
  F left = mix(T ? 104. : 196., chart.L, p);
  F base = mix(Q ? 930. : T ? 1453. : 798., chart.top + chart.dy * 6, p);
  F size = T ? 31 : 34;
  d.line(left, base, W - left, base, tint(muted, blush, p), 1.27 + .37 * p, (.46 + .18 * p) * a);
  // The other rows include separate build and browser studies.
  F q = s(.11, .95, p);
  d.save();
  d.clip(left - 4, base + 26, T ? 427 : 758, 66);
  d.mono("12 runs × 10K requests", left, base + 59 - 65 * q, size, muted, a * (1 - q), 0,
         T ? 407 : 720);
  d.mono("Methods + raw data", left, base + 59 + 65 * (1 - q), size, muted, a * q, 0,
         T ? 407 : 720);
  d.restore();
  d.mono("vesseljs.com/benchmarks", W - left, base + 59, size, blush, a, 1, T ? 426 : 720);
}
} // namespace measure
namespace catalog_race {
// Alpha.15, fresh catalog HTML at 32 clients on Linux ARM64.
constexpr F vesselMs = 1.10971, nextMs = 19.99017;
constexpr F slow = 100, start = 11.90 - slow * .001 * vesselMs;

void shop(Draw &d, F width, F height, F scan, F alpha) {
  const F left = T ? 0 : 295;
  const F delta = (width - left) / 3.;
  const F side = Q ? 150 : T ? 216 : 129;
  const F y = Q ? 55 : T ? 63 : (height - side) * .5;
  auto coverX = [&](int i) { return left + delta * i + (T ? (delta - side) * .5 : 20); };
  // The two sheets are the same size. First set out the paper, then print it.
  d.save();
  d.clip(0, 0, width, height);
  d.rect(0, 0, width, height, 0x241b20, alpha);
  for (int i = 0; i < 3; i++) {
    F x = coverX(i);
    d.rect(x, y, side, side, 0x382931, alpha);
    if (T) {
      d.rect(x + 23, y + side + 17, side - 46, 11, 0x382931, alpha);
    } else {
      d.rect(x + side + 23, height * .39 - 8, (i == 1 ? 156 : 171), 17, 0x382931, alpha);
      d.rect(x + side + 23, height * .65 - 6, (i == 1 ? 115 : 139), 12, 0x382931, alpha);
    }
  }
  F edge = width * scan;
  if (edge > 0) {
    d.save();
    d.clip(0, 0, edge, height);
    d.rect(0, 0, width, height, 0x36272e, alpha);
    F ox = T ? 38 : 31, oy = T ? 31 : height * .5;
    d.save();
    d.move(ox, oy);
    if (T)
      d.scale(.66);
    d.dot(22, 0, 22, porcelain, alpha);
    d.dot(22, 0, 9, 0x36272e, alpha);
    d.dot(22, 0, 3, porcelain, alpha);
    d.txt("Runout", 63, T ? 0 : -19, 37, porcelain, alpha, 0, -.055, 0);
    d.txt("Records", T ? 199 : 63, T ? 0 : 19, 37, porcelain, alpha, 0, -.055, 0);
    d.restore();
    if (T) {
      for (int j = -1; j <= 1; j++)
        d.line(width - 73, oy + j * 8, width - 38, oy + j * 8, porcelain, 2.5, alpha);
    } else {
      d.line(left - 7, 20, left - 7, height - 20, porcelain, 1.2, .37 * alpha);
    }
    const CGImageRef covers[] = {sleeve, meltSleeve, secondSleeve};
    const char *titles[] = {"Blue Hour", "Melt Index", "After Rain"};
    const char *artists[] = {"Emi Sato Trio", "Relay FM", "Billie West"};
    for (int i = 0; i < 3; i++) {
      F x = coverX(i);
      if (x > edge)
        break;
      d.photo(covers[i], x, y, side, side, alpha);
      if (T)
        d.txt(titles[i], x + side * .5, y + side + (Q ? 26 : 31), 29, porcelain, alpha, 1, -.035);
      else {
        d.txt(titles[i], x + side + 23, height * .38, 34, porcelain, alpha, 0, -.042, 0);
        d.txt(artists[i], x + side + 23, height * .65, 26, muted, alpha, 1, -.035, 0);
      }
    }
    d.restore();
  }
  if (scan > 0 && scan < 1) {
    d.save();
    d.clip(edge - 130, 0, 165, height);
    d.linear(edge - 130, 0, edge + 35, 0,
             {{0, blush, 0},
              {.73, blush, .12 * alpha},
              {.785, porcelain, .8 * alpha},
              {.797, blush, .24 * alpha},
              {1, blush, 0}});
    d.restore();
    d.rect(edge - 1.5, 0, 3, height, porcelain, alpha);
  }
  d.restore();
}

// The last two digits change every frame. Lock each numeral to the same
// optical width so the counter does not wobble while it is running.
void stopwatch(Draw &d, F ms, F right, F y, F size, U color, F alpha) {
  const F unitWidth = d.measure("ms", size, 0, -.035);
  d.txt("ms", right, y + .086 * size, size, color, alpha, 0, -.035, 1);
  F x = right - unitWidth - .239 * size;
  int n = lround(100 * ms);
  for (int pos = 0; pos < 3 || n; pos++, n /= 10) {
    if (pos == 2) {
      d.dot(x - .108 * size, y + .297 * size, .063 * size, color, alpha);
      x -= .214 * size;
    }
    d.txt(to_string(n % 10), x - .301 * size, y, size, color, alpha);
    x -= .602 * size;
  }
}

void lane(Draw &d, int i, F left, F right, F top) {
  const F t = d.t, total = i ? nextMs : vesselMs;
  const F passed = clamp((t - start) * 1000. / slow, 0., total);
  const F scan = passed / total;
  const F finish = start + total * .001 * slow;
  const F enter = ride(10.78 + .07 * i, 11.49 + .07 * i, t);
  const F opacity = s(10.776 + .078 * i, 11.136 + .078 * i, t);
  if (opacity < .001)
    return;
  const F fold = glide(i ? 13.76 : 13.53, i ? 14.17 : 14., t);
  const F shift = glide(13.60 + .09 * i, 14.27 + .06 * i, t);
  const F initialY = top + (Q ? 55 : T ? 78 : 63) + (Q ? 368 : T ? 462 : 262) * i;
  const F destY = (Q ? 728 : T ? 1181 : 483) + (Q ? 156 : T ? 177 : 202) * i;
  const F px = mix(left, T ? left : 914, shift);
  const F py = mix(initialY, destY - 72, shift) + (1 - enter) * 112;
  const F width = right - px;
  const F barY = py + 66;
  const F rail = mix(py + (Q ? 320 : T ? 394 : 214), barY + 21, fold);
  const F squash = 1 - fold;
  const F h = Q ? 257 : T ? 332 : 158;
  const F f = T ? 43 : 46;
  const F size = f + (1 - shift) * (T ? 2 : 7);
  F join = measure::pan(t - 1);
  F labels = 1 - s(14.50, 14.91, t - 1);
  if (!i)
    d.mark(px + 20, py, 42, blush, opacity * labels);
  d.txt(i ? "Next.js App Router" : "Vessel", px + (i ? 0 : 57), py, size, porcelain,
        opacity * labels, 1, -.045, 0, 510);
  const F snap = g((t - finish - .034) / .056);
  // Read the clock at the center of the shutter so all subframes agree.
  F stamp = clamp((round(t * 60) / 60 - start) * 1000. / slow, 0., total);
  measure::Chart chart;
  // Land both stopwatches in the first row of the comparison.
  stopwatch(d, stamp, mix(right, i ? chart.R : chart.M, join), mix(py, chart.row(0), join),
            mix(size + 1 + snap * 6, chart.fs, join), i ? tint(porcelain, muted, join) : blush,
            opacity);
  if (labels < .001)
    return;
  d.save();
  d.alpha(labels);
  d.move(0, -s(14.50, 14.91, t - 1) * 34.);
  if (squash > .001) {
    d.save();
    d.move(px, rail - squash * h);
    d.scale(width / (right - left), squash);
    shop(d, right - left, h, scan, opacity * (1 - s(0, .72, fold)));
    d.restore();
  }
  const F trackH = mix(6, 40, fold);
  const F y = rail - trackH;
  d.rect(px, rail - trackH * .5, width, 2, muted, opacity * .34);
  const F dist = width * passed / nextMs;
  if (dist > .001) {
    d.rect(px, y, dist, trackH, i ? 0xb89ba4 : blush);
    if (i) {
      d.save();
      d.clip(px, y, dist, trackH);
      for (int j = 0; j < dist + 34; j += 8)
        d.line(px + j, y, px + j - 22, y + 43, night, 1.9, .73 * fold);
      d.restore();
    }
    d.rect(px + dist - 2, rail - 10, 4, 13, porcelain, squash);
  }
  for (int m = 0; m <= 40; m++)
    d.rect(px + width * m / 40, rail + 8, 1.2, m % 10 ? 5 : 14, muted, .59 * opacity * fold);
  d.restore();
}
} // namespace catalog_race

void race(Draw &d) {
  F t = d.t, L = T ? 104 : 196, R = W - L, top = firstRule();
  F a = s(11.16, 11.57, t) * (1 - s(13.52, 13.93, t));
  d.mono("Catalog HTML  /  100× slow motion", d.x, top - 61, 33, muted, a);
  // Track directly under the droplet ripple.
  d.save();
  d.move(0, ruleHeight(t - 5.) - top);
  for (int j = 0; j < 2; j++)
    catalog_race::lane(d, j, L, R, top);
  d.restore();
  if (t > 15.99)
    return;
  d.save();
  d.alpha(1. - s(15.51, 15.953, t));
  d.move(-91 * e(15.5, 15.97, t), 0);
  const F when = T ? 13.872 : 13.885;
  if (t <= when) {
    d.restore();
    return;
  }
  F size = Q ? 211 : T ? 246 : 239, valY = top + (Q ? 127 : T ? 163 : 173);
  F type = Q ? 72 : T ? 85 : 75, line = valY + (Q ? 144 : T ? 177 : 165), leading = Q ? 76 : T ? 89 : 78;
  // Introduce each line as the chart moves out of its way.
  auto reveal = [&](const char *str, F x, F y, F sz, U c, int n) {
    F delay = when + n * (T ? .061 : .058);
    F k = ride(delay, delay + .42, t);
    F dx = T ? 0 : -93 * (1 - k);
    F dy = T ? -34 * (1 - k) : 0;
    d.txt(str, x + dx, y + dy, sz, c, s(delay, delay + .194, t), 1, n ? -.052 : -.085, 0);
  };
  reveal("94%", L - 8, valY, size, blush, 0);
  reveal("lower median", L, line, type, porcelain, 1);
  reveal("response time", L, line + leading, type, porcelain, 2);
  reveal("vs. Next.js", L, line + 2 * leading, Q ? 60 : T ? 70 : 63, blush, 3);
  d.restore();
}
