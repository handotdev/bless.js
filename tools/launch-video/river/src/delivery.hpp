#pragma once
namespace measure {
// The native POST form in tools/npm/benchmarks/dynamic/page.tsx.
// The numbers below describe the initial visit with scripting enabled.
// They are separate from the subsequent 303 and refreshed HTML page.
struct Reading {
  string name, primary, next;
};
const Reading readings[] = {
    {"Response time", "1.11 ms", "19.99 ms"},     {"Server memory", "239.2 MiB", "397.0 MiB"},
    {"CPU per request", "72.5 µs", "875 µs"},     {"Clean build", "1.72 s", "5.37 s"},
    {"First interaction", "253.0 ms", "326.1 ms"}, {"Browser JavaScript", "0 B", "136,735 B"}};
struct Step {
  F t, load, down, write, back, done, exit;
  F bx, by, bw, bh, scale, serverX, serverY, serverSize, foot, headline;
  static constexpr F click = 18.50, handoff = 20.72, gone = 21.516;
  static constexpr F pinX = 35., pinY = 103.;
  Step(F sec) : t(sec) {
    load = e(17.096, 17.659, t);
    down = g((t - click) / .064);
    write = e(18.529, 19.071, t);
    back = e(19.136, 19.758, t);
    done = s(19.682, 19.969, t);
    exit = glide(handoff, gone, t);
    headline = Q ? 102. : T ? 275. : 198.;
    bx = T ? 540 : 524;
    by = Q ? 442 : T ? 749 : 550;
    scale = Q ? .85 : T ? 1.144 : 1.;
    bw = 718 * scale;
    bh = 404 * scale;
    serverX = T ? 540 : 1505;
    serverY = Q ? 778 : T ? 1292 : 550;
    serverSize = Q ? .61 : T ? .79 : 1.04;
    foot = Q ? 978. : T ? 1572. : 882.;
  }
};
void sheetOfNumbers(Draw &d, const Step &v) {
  F t = v.t;
  if (t < 14.471 || t >= 17.42)
    return;
  Chart l;
  F now = pan(t), away = s(16.41, 16.765, t);
  F a = s(.42, .99, now) * (1. - away);
  F L = l.L, R = l.R, M = l.M, top = l.top, dy = l.dy, fs = l.fs;
  F head = top - 63 - 72 * away + 46 * (1 - now);
  d.mono("Benchmark", L, head, T ? 31 : 34, muted, a, 0);
  d.txt("Vessel", M, head, fs, blush, a, 0, -.055, 1);
  d.txt("Next.js", R, head, fs, muted, a, 1, -.055, 1);
  F emphasis = s(16.041, 16.52, t);
  for (int i = 0; i < 6; i++) {
    F when = i ? 14.978 + .047 * i : 14.843;
    F lift = ride(when, when + .41, t);
    F fade = s(when, when + .196, t);
    F xout = e(16.33 + i * .043, 16.83 + .032 * i, t);
    F dim = 1. - s(16.361 + .042 * i, 16.706 + .044 * i, t);
    F left = L, right = R;
    F y = l.row(i) + 53 * (1. - lift) - (i == 5 ? 0 : 161) * xout;
    if (!i)
      y = mix(l.row(0) + 46, l.row(0), now) - 161 * xout;
    F alpha = fade * dim;
    F barY = y - dy * .5;
    auto m = readings[i];
    if (i == 5) {
      F focus = emphasis * (1. - s(16.534, 16.829, t));
      d.box(L - 26, y - dy * .478, (R - L + 52) * emphasis, .959 * dy, 8, 0x411a25, .79 * focus);
      d.rect(L - 26, barY + 4, 4, dy - 8, blush, focus);
    }
    if (i)
      d.line(left, barY, right, barY, 0xa58c95, 1.55, .46 * alpha);
    // The last label and its value travel together in receipt().
    if (i != 5)
      d.txt(m.name, left, y, fs, porcelain, alpha, 1, -.047, 0, T ? 336 : 572);
    if (i == 0) {
      if (t < 15.305)
        continue;
      catalog_race::stopwatch(d, catalog_race::vesselMs, M, y, fs, blush, dim);
      catalog_race::stopwatch(d, catalog_race::nextMs, R, y, fs, muted, dim);
      continue;
    }
    if (i != 5)
      d.txt(m.primary, M, y, fs, blush, alpha, 0, -.043, 1, T ? 225 : 380);
    d.txt(m.next, R, y, fs, muted, i == 5 ? fade * (1 - s(16.423, 16.751, t)) : alpha, 1, -.043, 1,
          T ? 254 : 356);
  }
}
void perforations(Draw &d) {
  for (int i = 0; i < 35; i++) {
    F x = -63 + i * 6.9, y = -12;
    d.box(x, y + .8, 3.41, 25, 1.71, 0xac5f53, .36);
    d.box(x, y, 3.32, 24.61, 1.6, 0x110913);
    if (i % 5 == 1)
      d.rect(x, y, .58, 24, 0xab4630, .21);
  }
}
void unit(Draw &d, F y, F h, F brightness, int layer, F t) {
  F a = brightness;
  d.save();
  d.move(0, y);
  F w = 440, r = 14;
  // Extruded aluminium, a shallow rake, individually chamfered panels.
  d.save();
  castShadow(d, 17, .75, 0, 14);
  d.box(-w * .49, -h * .4, w * .98, h * .97, r, 0x1d1015);
  d.restore();
  d.save();
  d.begin(-220, -h * .5 + 13);
  d.to(-200, -h * .5 - 29);
  d.to(196, -h * .5 - 29);
  d.to(220, -h * .5 + 11);
  d.close();
  d.mask();
  d.linear(-220, 0, 220, 0,
           {{0, 0x522630},
            {.075, 0x965344},
            {.22, 0x351925},
            {.63, 0x1b1018},
            {.9, 0x27151c},
            {1, 0x743b30}});
  for (int i = 0; i < 40; i++)
    d.line(-220, -h * .5 - i, 220, -h * .5 - i, 0xf8cebe, .91, .06 * rnd(i));
  d.restore();
  d.save();
  d.roundPath(-220, -h * .5, 440, h, r);
  d.mask();
  if (layer == 0)
    d.linear(-220, 0, 220, 0,
             {{0, 0x651322},
              {.02, 0xe83322},
              {.15, 0xb51026},
              {.52, 0x7b0f24},
              {.89, 0x590e21},
              {.986, 0x8f2331},
              {1, 0x43202b}});
  else
    d.linear(-220, 0, 220, 0,
             {{0, 0x26121c},
              {.021, 0x542b2e},
              {.15, 0x402429},
              {.52, 0x1c151b},
              {.89, 0x211921},
              {.98, 0x351c23},
              {1, 0x140b13}});
  d.haze(-178, 0, 336, h * .97, layer ? 0xf9753c : 0xff4225, (layer ? .11 : .32) + a * .27);
  d.haze(131, 0, 127, h, 0xf22728, a * .66);
  d.line(-220, -h * .5 + 2, 220, -h * .5 + 2, 0xffbf96, 1.7, .57);
  d.line(-220, h * .5 - 3, 220, h * .5 - 3, 0x030307, 4, .66);
  for (int i = 0; i < int(h); i++)
    d.line(-220, i - h * .5, 220, i - h * .5, i % 2 ? 0x070406 : 0xffddd7, .41,
           .14 * rnd(i + 8454));
  if (layer == 0) {
    d.mark(-156, -1.5, 46, 0x480916);
    d.mark(-156, .2, 44, 0xffc693);
    d.mark(-156, 1.6, 43.1, 0xfff0bc, .73);
    for (int i = 0; i < 9; i++) {
      F x = 77 + i * 11;
      F q = .14 + .86 * g((4 + 5 * sin(t * 10) - i) / 2.7);
      d.box(x, -8, 4.7, 15, 2, 0x2d1019);
      d.box(x, -7.5, 4.2, 14, 2, 0xffbb89, q * (a + .18));
    }
  } else {
    perforations(d);
    for (int i = 0; i < 3; i++) {
      F x = -164 + i * 26;
      F q = .21 + .79 * g((1 + 1.66 * sin(t * 6 + layer) - i) / .88);
      d.dot(x, 0, 6.9, 0x10090d);
      d.dot(x, -.7, 5, 0xca4534, .87);
      d.dot(x, -.7, 4.4, 0xffd8a0, q + .68 * a);
      d.haze(x, -.7, 34, 30, 0xff5e23, .57 * q + a * .4);
    }
  }
  d.restore();
  d.roundPath(-220, -h * .5, 440, h, r);
  d.stroke(0xf3aa8a, 1.03, .53);
  d.restore();
}
void server(Draw &d, const Step &v) {
  F pulse = g((v.t - 19.073) / .162) + .75 * g((v.t - 17.166) / .18);
  F appear = ride(16.827, 17.42, v.t);
  if (appear < .002)
    return;
  d.save();
  d.move(v.serverX + (1. - appear) * (T ? 0 : 316), v.serverY + (1 - appear) * (Q ? 28 : T ? 224 : 0));
  d.scale(v.serverSize);
  d.haze(0, 70, 508, 333, 0xf72716, .13 + pulse * .21);
  F z = 1. + .018 * pulse;
  d.scale(z);
  for (int j = 2; j >= 0; j--) {
    F arrive = ride(16.784 + (2 - j) * .059, 17.224 + (2 - j) * .059, v.t);
    if (arrive < .01)
      continue;
    d.save();
    d.alpha(s(.08, .72, arrive));
    d.move(0, -(1. - arrive) * 139);
    unit(d, (-1 + j) * (85 + pulse * 13), 76, pulse, j, v.t);
    d.restore();
  }
  d.restore();
}
// The confirmation badge and the record share a spindle. This is
// painted once, on top of the browser, so it survives the transition.
void badge(Draw &d, F x, F y, F radius, F opacity) {
  if (opacity < .001 || radius < .1)
    return;
  d.save();
  d.move(x, y);
  d.scale(radius / 24.);
  d.dot(0, 0, 24., 0xaa1037, opacity);
  d.begin(-11, -.21);
  d.to(-2.6, 8.1);
  d.to(12, -7.74);
  d.stroke(0xffeee6, 4.6, opacity);
  d.restore();
}

void browserBody(Draw &d, const Step &v) {
  const U paper = 0xfff5ed, accent = 0xb10b32, graphite = 0x25151b;
  F ready = s(17.237, 17.662, v.t);
  F pop = ride(17.248, 17.776, v.t);
  if (ready < 1) {
    d.box(-312, -83, 237, 237, 9, 0xf2e4e0, 1. - ready);
    d.box(-11, -43, 261, 35, 8, 0xf0ded9, 1. - ready);
    d.box(-11, 63, 204, 78, 39, 0xf0ded9, 1. - ready);
  }
  if (ready < .001)
    return;
  d.save();
  d.alpha(ready);
  CGContextBeginTransparencyLayer(d.c, nullptr);
  d.move(0, 21 * (1. - pop));
  // Use the same sunset as the printed jacket. No extra type on the thumbnail.
  d.save();
  d.roundPath(-312, -83, 237, 237, 10);
  d.mask();
  d.photo(sleeve, -371, -184, 355, 355);
  d.restore();
  d.txt("Blue Hour", -12, -17, 69, graphite, 1, 0, -.065, 0, 333);
  d.save();
  F tuck = e(Step::handoff, Step::handoff + .237, v.t);
  d.move(mix(106, Step::pinX, tuck), Step::pinY);
  d.scale(1. - v.down * .068);
  F half = mix(118, 44, tuck);
  d.box(-half, -44, half * 2, 88, 44, tint(accent, 0xf9d4d2, v.done), 1. - tuck);
  d.clip(-118, -43, 236, 86);
  d.txt("Save", 0, -86 * v.done, 45, paper, 1, 1, -.046);
  d.txt("Saved", 29, 86 * (1. - v.done), 42, accent, 1 - s(0, .501, tuck), 1, -.047);
  d.restore();
  CGContextEndTransparencyLayer(d.c);
  d.restore();
}
void browser(Draw &d, const Step &v) {
  F a = ride(16.63, 17.392, v.t);
  if (a < .004)
    return;
  d.save();
  d.move(v.bx + (T ? 0 : -212) * (1 - a), v.by + 92 * (1 - a));
  d.scale(v.scale * (.945 + .055 * a));
  d.alpha(s(16.838, 17.161, v.t));
  const U paper = 0xfff5ed, accent = 0xb10b32, graphite = 0x25151b;
  d.save();
  castShadow(d, 47, .48, 1, 31);
  d.box(-356, -197, 710, 399, 29, 0x28141d);
  d.restore();
  d.save();
  d.roundPath(-359, -202, 718, 404, 26);
  d.mask();
  d.rect(-359, -202, 718, 404, paper);
  d.rect(-359, -202, 718, 73, 0xe6d7d2);
  for (int i = 0; i < 3; i++)
    d.dot(-318 + i * 27, -166, 8.3, 0x745962, .76 - i * .17);
  d.line(-359, -129, 359, -129, 0x56303c, 1, .23);
  d.rect(-359, -131, 718 * s(19.205, 19.786, v.t), 4, accent,
         s(19.16, 19.33, v.t) * (1 - s(19.75, 19.973, v.t)));
  browserBody(d, v);
  d.restore();
  d.save();
  d.t = v.t;
  clicker(d, 169, 121, Step::click, 1);
  d.restore();
  d.restore();
}

// Moving packets are illustrative. Their order matches the Chrome trace
// GET 200, POST /pick, redirect 303, GET 200. The trailer shows the two directions visually.
void traffic(Draw &d, const Step &v) {
  F t = v.t;
  F intro = s(16.944, 17.37, t);
  if (intro < .001)
    return;
  F nearX = T ? W * .5 : v.bx + v.bw * .5 + 12;
  F nearY = T ? v.by + v.bh * .5 + 18 : v.by;
  F farX = T ? nearX : v.serverX - 245;
  F farY = T ? v.serverY - (Q ? 89 : 131) : nearY;
  F a = 1 - s(18.291, 18.481, t);
  F b = s(18.466, 18.618, t) * (1 - s(19.064, 19.196, t));
  F c = s(19.135, 19.276, t);
  auto line = [&](F off, U col, F width, F strength) {
    F dx = T ? off : 0, dy = T ? 0 : off;
    d.line(nearX + dx, nearY + dy, farX + dx, farY + dy, col, width, strength * intro);
  };
  line(0, 0x705057, 2.2, .86);
  F distance = T ? farY - nearY : farX - nearX;
  auto transit = [&](F at, F a, F sign, U color) {
    if (a < .001)
      return;
    d.save();
    d.move(nearX, nearY);
    d.turn(T ? PI * .5 : 0.);
    if (sign < 0) {
      d.move(distance, 0);
      d.scale(-1, 1);
    }
    F x = distance * at;
    d.line(0, 0, x, 0, color, 4.5, a);
    d.save();
    d.clip(0, -26, distance, 52);
    d.haze(x, 0, 142, 16, blush, .41 * a);
    d.line(max(0., x - 17), 0, x, 0, color, 4.3, a);
    for (int n = 1; n <= 5; n++) {
      F xx = x - 14 - n * 23;
      d.line(xx, 0, xx + 9, 0, color, 4.2 * (1. - n * .08), a * (1 - n * .113));
    }
    d.restore();
    d.begin(x - 18, -15);
    d.to(x, 0);
    d.to(x - 18, 15);
    d.stroke(color, 4.1, a);
    d.restore();
  };
  transit(v.load, a * intro, -1, porcelain);
  transit(v.write, b, 1, blush);
  transit(v.back, c, -1, porcelain);
}
void heading(Draw &d, const Step &v) {
  F t = v.t, y = v.headline;
  F a = ride(16.702, 17.307, t), b = ride(16.841, 17.64, t);
  if (a <= .001)
    return;
  if (T) {
    d.txt("Server-first.", d.x, y + 76 * (1 - a), Q ? 106 : 122, porcelain, a, 0, -.063, .5, 913);
    d.txt("Zero JavaScript by default.", d.x, y + (Q ? 101 : 119) + 52 * (1 - b), 66, blush, b, 1, -.051, .5,
          903);
  } else {
    F sz = 82;
    F w1 = d.measure("Server-first.", sz, 0, -.059),
      w2 = d.measure("Zero JavaScript by default.", sz, 1, -.059);
    F left = (W - w1 - w2 - 23) * .5;
    d.txt("Server-first.", left, y - 8 + 67 * (1 - a), sz, porcelain, a, 0, -.059, 0);
    d.txt("Zero JavaScript by default.", left + w1 + 23, y + 67 * (1 - b), sz, blush, b, 1, -.059,
          0);
  }
}
// Keep one measurement visible as the other five peel away. It is
// the initial script transfer on this Save page, with scripting enabled.
void receipt(Draw &d, const Step &v) {
  F t = v.t;
  const F at = 14.978 + .047 * 5;
  F intro = s(at, at + .196, t);
  if (intro <= 0)
    return;
  const Chart l;
  F settle = e(16.566, 17.269, t);
  F typeSize = Q ? 52 : T ? 58 : 64;
  F valueSize = Q ? 66 : T ? 70 : 81;
  F pulse = g((t - 19.959) / .132);
  F labelW = d.measure(readings[5].name, typeSize, 1, -.049);
  F valueW = d.measure(readings[5].primary, valueSize, 0, -.044);
  F half = .5 * (labelW + valueW + (T ? 51 : 63));
  F y = mix(l.row(5) + 53 * (1. - ride(at, at + .41, t)), v.foot, e(16.59, 17.146, t));
  F left = mix(l.L, d.x - half, settle);
  F right = mix(l.M, d.x + half, settle);
  d.txt(readings[5].name, left, y, mix(l.fs, typeSize, settle), porcelain, intro, 1,
        mix(-.047, -.049, settle), 0, mix(T ? 404 : 572, labelW + 1, settle));
  d.txt(readings[5].primary, right, y, mix(l.fs, valueSize, settle) + 3 * pulse,
        blush, intro, 0, -.044, 1);
}
void delivery(Draw &d, F sec) {
  Step v(sec);
  if (sec < 17.42)
    sheetOfNumbers(d, v);
  F exit = v.exit;
  if (exit >= .9999) return;
  d.save();
  if (sec >= Step::handoff) {
    d.alpha(1. - s(Step::handoff + .014, Step::gone - .108, sec));
    CGContextBeginTransparencyLayer(d.c, nullptr);
    d.pivot(v.bx + Step::pinX * v.scale, v.by + Step::pinY * v.scale, 1. - .24 * exit);
  }
  heading(d, v);
  receipt(d, v);
  if (sec > 16.61) {
    d.save();
    d.move(exit * (T ? 0 : 66), 0);
    server(d, v);
    d.restore();
    traffic(d, v);
    browser(d, v);
  }
  if (sec >= Step::handoff)
    CGContextEndTransparencyLayer(d.c);
  d.restore();
  if (sec < Step::handoff)
    badge(d, v.bx + Step::pinX * v.scale, v.by + Step::pinY * v.scale,
          24 * v.scale * v.done * (1 + .104 * g((sec - 19.969) / .11)), v.done);
}
} // namespace measure
