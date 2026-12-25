#pragma once
// Blue Hour, item HL-017 from the Runout Records example.
// Keep the sleeve, vinyl and paper in one continuous coordinate system.
void sheet(Draw &d) {
  d.linear(0, H, W, 0, {{0, 0xf5e9df}, {.6, 0xfffaf2}, {1, 0xfcf2e7}});
  d.haze(d.x, H * 1.15, W * .97, H * .61, 0xd5a799, .135);
}
void castShadow(Draw &d, F radius, F alpha, F dx = 0, F dy = 0) {
  auto color = CGColorCreateGenericRGB(.18, .034, .044, alpha);
  CGContextSetShadowWithColor(d.c, CGSizeMake(dx, dy), radius, color);
  CGColorRelease(color);
}
void sleeveShadow(Draw &d, F side, F elevation) {
  d.save();
  castShadow(d, side * (.049 + .022 * elevation), .24, side * .013, side * .040);
  d.rect(-side * .49, -side * .49, side * .98, side * .98, 0x321722);
  d.restore();
  d.save();
  castShadow(d, side * .009, .22, side * .004, side * .008);
  d.rect(-side * .496, -side * .496, side * .992, side * .992, 0x2f131c);
  d.restore();
}
void groove(Draw &d, F x, F y, F r, F turn, F open, bool second) {
  if (r < 5)
    return;
  d.save();
  d.move(x, y);
  d.save();
  castShadow(d, 21, .24, 3, 13);
  d.dot(0, 0, r, 0x111015);
  d.restore();
  d.save();
  d.circle(0, 0, r);
  d.mask();
  d.linear(-r, -r, r, r, {{0, 0x181319}, {.38, 0x231e23}, {.59, 0x110f14}, {1, 0x242129}});
  // The reflections move across the grooves as the record is lifted.
  d.save();
  d.turn(.13 * sin(turn * .91) + .34 + .14 * (1 - open));
  for (int j = 0; j < 2; j++) {
    d.turn(PI);
    d.save();
    d.begin(0, 0);
    d.to(-r * .78, -r * 1.12);
    d.to(r * .89, -r * 1.1);
    d.close();
    d.mask();
    d.linear(-r * .53, -r, r * .67, -r,
             {{0, 0xac8d93, 0},
              {.25, 0xe8d3c3, .12},
              {.53, 0xfff3e8, .29},
              {.74, 0xaaa6c7, .10},
              {1, 0x928391, 0}});
    d.restore();
  }
  d.restore();
  for (int j = 0; j < 117; j++) {
    F k = (.356 + j * .00522);
    d.circle(0, 0, k * r);
    d.stroke(j % 29 < 2 ? 0x030205
             : j % 2    ? 0xc3aebb
                        : 0x09060c,
             .63 + r * .00036, j % 2 ? .17 + .12 * rnd(j) : .68);
  }
  d.haze(.69 * r, -.55 * r, r * .59, r * .78, 0xffdbb1, .087);
  d.circle(0, 0, r * .99);
  d.stroke(0xa19697, 1.4, .83);
  d.restore();
  // A printed A-side label with the demo's actual last track.
  d.save();
  d.turn(turn);
  d.scale(r / 300.);
  U deep = second ? 0x0e483b : 0x6d1835;
  d.dot(0, 0, 103, 0x161017);
  d.dot(0, 0, 99, second ? 0xc4de98 : 0xe6b5a3);
  for (int j = 0; j < 4; j++) {
    d.circle(0, 0, 91 - j * 2);
    d.stroke(deep, .84, .44);
  }
  d.txt(second ? "After Rain" : "Harbor Light", 0, -49, 20, deep, 1, 0, -.054);
  d.mono(second ? "SIDE B" : "SIDE A", 0, -24, 9, deep);
  d.mono(second ? "B" : "A", 66, 1, 25, deep);
  d.mono("33", -64, 2, 18, deep);
  d.mono(second ? "02" : "03  LAST FERRY", 0, 40, 10, deep);
  d.mono(second ? "" : "HL-017", 0, 57, 10, deep);
  d.dot(0, 0, 10, deep);
  d.dot(0, 0, 5, 0xfaefe3);
  d.restore();
  d.restore();
}
void printAlbum(Draw &d, CGImageRef im, F x, F y, F w, F roll, F alpha = 1) {
  if (alpha < .001)
    return;
  d.save();
  d.move(x, y);
  d.turn(roll);
  d.scale(w / 600);
  sleeveShadow(d, 600, .49);
  d.rect(-300, -296, 600, 600, 0x2b161c);
  d.photo(im, -300, -300, 600, 600, alpha);
  d.save();
  d.clip(-300, -300, 600, 600);
  d.linear(-300, 0, 300, 0,
           {{0, 0xfff9ea, .06},
            {.004, 0x302436, .45},
            {.012, 0x230d19, .2},
            {.02, 0xfff9ea, .17},
            {.078, 0xfff9ea, .05},
            {.9, 0xfff9ea, 0},
            {1, 0x3b243b, .09}});
  d.line(-298, -299, 298, -299, cream, 2, .37);
  d.line(-292, -299, -292, 299, 0x2f071b, 1, .35);
  d.restore();
  d.restore();
}
void clicker(Draw &d, F cx, F cy, F at, F k) {
  F t = d.t, r = ride(at - .78, at - .045, t), gone = glide(at + .18, at + .69, t);
  F opacity = s(at - .81, at - .4, t) * (1 - gone) * k;
  if (opacity < .001)
    return;
  F x = cx + 262 * (1 - r) + 113 * gone, y = cy + 177 * (1 - r) + gone * 135;
  d.save();
  d.move(x, y - 26 * sin(PI * r));
  d.scale(1 - .102 * g((t - at) / .067));
  d.alpha(opacity);
  d.turn(-.235 + .107 * (1 - r));
  for (int j : {0, 1}) {
    d.begin(0, 0);
    d.to(1, 54);
    d.to(15, 40);
    d.to(24, 60);
    d.to(34, 56);
    d.to(25, 36);
    d.to(45, 36);
    d.close();
    if (!j) {
      d.save();
      castShadow(d, 5, .16, 1, 3);
      d.stroke(0xfffbf7, 6);
      d.restore();
    } else
      d.fill(0x271922);
  }
  d.restore();
}
struct Flow {
  F t, enter, grid, edit, fold, finish, ax, ay, side, rotate, insert, slide, action, lift;
  Flow(F time) : t(time) {
    enter = e(9.43, 10.34, t);
    grid = glide(12.54, 13.38, t) - glide(14.70, 15.40, t);
    edit = glide(14.73, 15.46, t);
    fold = glide(19.02, 20.73, t);
    finish = glide(22.67, 23.92, t);
    slide = glide(18.09, 18.94, t);
    lift = ride(9.61, 10.77, t);
    ax = (T ? W * .415 : W * .219) - (T ? 952 : 806) * grid + (1 - lift) * -80;
    ay = (T ? H * .596 : H * .449) + grid * 132 + (1 - lift) * 118;
    ay += edit * (T ? 82 : 18);
    ay += fold * (T ? -37 : 61);
    side = (T ? 434 : 476) * (1 - .08 * edit + .12 * fold - .1 * grid);
    ax += fold * (T ? 72 : 47);
    rotate = -.084 * (1 - fold) + .036 * edit + .019 * slide;
    insert = ride(10.03, 11.70, t) - s(17.93, 18.48, t) * .70 + ride(18.51, 19.20, t) * .70;
    insert *= 1 - s(19.05, 20.16, t);
    action = ay + side * .5 + (T ? 108 : 118);
  }
};
void album(Draw &d, Flow c) {
  F t = c.t;
  F x = c.ax, y = c.ay, r = c.side;
  F out = c.insert;
  F center = x + r * (.10 + .384 * out - .1 * s(19.04, 20.4, t)), ty = y - r * .012;
  F spin = (t - 10) * .61 + .18 * e(10., 11.5, t) + s(17.93, 18.77, t) * 1.78;
  groove(d, center, ty, r * .48, spin, out, t > 18.47);
  {
    if (c.slide > .002)
      printAlbum(d, secondSleeve, x + r * .064 * (1 - c.slide), y - r * .067 * (1 - c.slide), r,
                 c.rotate + .112 * (1 - c.slide));
    if (c.slide < .999)
      printAlbum(d, sleeve, x - 1.1 * W * c.slide, y + r * c.slide * .77, r,
                 c.rotate - .42 * c.slide);
  }
}
void control(Draw &d, Flow c) {
  F t = c.t, at = c.edit > .5 ? 18.12 : 11.83;
  F k = (c.edit > .5 ? s(15.99, 16.48, t) : s(10.21, 10.83, t) * (1 - s(12.56, 12.98, t))) *
        (1 - s(18.94, 19.39, t)) * (1 - s(0, .66, c.grid));
  if (k < .001)
    return;
  F saved = s(11.83, 12.015, t), press = g((t - at) / .071);
  F cy = c.action + (1 - k) * 41;
  F bx = c.ax + c.side * .45 + (T ? 64 : 47), sz = T ? 37 : 34;
  F w = c.edit > .5 ? 274 : 235;
  F cx = c.ax - c.side * .491;
  d.save();
  d.alpha(k);
  if (c.edit > .5) {
    d.txt(c.slide > .42 ? "Billie West" : "Emi Sato Trio", cx, cy, sz, plum, 1, 1, -.041, 0, 252);
  } else {
    d.txt("Saved records", cx, cy, sz, plum, 1, 1, -.04, 0, 250);
    F xx = cx + d.measure("Saved records", sz, 1, -.04) + sz * .65;
    d.save();
    d.clip(xx - 24, cy - 24, 48, 48);
    d.txt("0", xx, cy - 54 * saved, sz, aubergine, 1);
    d.txt("1", xx, cy + 54 - 54 * saved, sz, wine, 1);
    d.restore();
  }
  d.save();
  d.move(bx, cy);
  d.scale(1 - press * .045);
  U paint = (c.edit > .5 || t < 11.84) ? wine : 0xf4e1dc;
  d.box(-w / 2, -42, w, 84, 42, paint);
  if (c.edit > .5) {
    d.txt(c.slide > .42 ? "After Rain" : "Blue Hour", -20, 0, 31, porcelain, 1, 1, -.04);
    d.line(80, 0, 105, 0, porcelain, 2.4);
    d.begin(95, -10);
    d.to(105, 0);
    d.to(95, 10);
    d.stroke(porcelain, 2.5);
  } else if (saved < .32) {
    d.begin(-58, -15);
    d.to(-36, -15);
    d.to(-36, 15);
    d.to(-47, 7);
    d.to(-58, 15);
    d.close();
    d.stroke(porcelain, 2.8);
    d.txt("Save", 21, 0, 34, porcelain, 1, 1, -.04);
  } else
    d.txt("Remove", 0, 0, 32, wine, 1, 1, -.04);
  d.restore();
  d.restore();
  clicker(d, bx + w * .29, cy + 13, at, k);
}
struct Reading {
  string label, primary, baseline;
};
const Reading readings[] = {
    {"Save form JS", "0 B", "136,735 B"},       {"Response time", "0.69 ms", "15.27 ms"},
    {"Server memory", "46.7 MiB", "408.8 MiB"}, {"CPU per request", "37 µs", "690.5 µs"},
    {"Clean build", "1.34 s", "3.19 s"},        {"First interaction", "65.6 ms", "296.3 ms"}};
void ledger(Draw &d, Flow c) {
  F t = c.t, v = c.grid;
  F L = T ? 88 : 232, right = W - L, middle = T ? 679 : 1180;
  F top = T ? 474 : 190, dy = T ? 144 : 109;
  F fs = T ? 37 : 48;
  F a = s(.77, .992, v);
  if (v > .001) {
    F base = top - 61;
    d.save();
    d.alpha(a);
    d.mono("Benchmark", L, base, T ? 30 : 34, plum, 1, 0);
    d.txt("Vessel", middle, base, fs, wine, 1, 0, -.05, 1);
    d.txt("Next.js", right, base, fs, plum, 1, 1, -.05, 1);
    d.restore();
    for (int i = 0; i < 6; i++) {
      F yy = top + i * dy;
      F z = s(.76 + .029 * i, .972 + .005 * i, v);
      if (z <= 0)
        continue;
      yy += (1 - z) * 91;
      auto row = readings[i];
      d.line(L, yy, right, yy, 0x995c61, i == 0 ? 2 : 1, z * (i ? .38 : .77));
      F m = yy + dy * .5;
      d.txt(row.label, L, m, fs, aubergine, z, 1, -.047, 0, T ? 319 : 578);
      if (i)
        d.txt(row.primary, middle, m, fs, wine, z, 0, -.043, 1, T ? 218 : 380);
      d.txt(row.baseline, right, m, fs, plum, z, 1, -.043, 1, T ? 256 : 356);
    }
    d.line(L, top + 6 * dy, right, top + 6 * dy, wine, 1.5, a * .7);
    d.mono("vesseljs.com/benchmarks", L, top + 6 * dy + 59, T ? 29 : 31, plum, a, 0);
  }
  if (c.t < 14.66) {
    F axis = T ? W * .5 : W * .713;
    F heading = T ? 400 : 334;
    F visible = (1 - s(.02, .335, v)) * s(9.76, 10.39, t);
    d.txt("Server-first.", axis, heading - v * 134, T ? 126 : 121, aubergine, visible, 0, -.064, .5,
          T ? 907 : 775);
    d.txt("Zero JavaScript by default.", axis, heading + 123 - v * 134, T ? 68 : 60, plum, visible,
          1, -.048, .5, T ? 912 : 742);
  }
  F scale = T ? 266 : 318, axis = T ? W * .5 : W * .713;
  F target = middle - .5 * d.measure("0 B", fs, 0, -.043);
  F y = T ? 739 : 696;
  F a0 = s(10.02, 10.65, t) * (1 - s(14.835, 14.988, t));
  F focus = s(0, .81, v);
  F f = mix(scale, fs, focus);
  if (a0 > .001)
    d.txt("0 B", mix(axis, target, focus), mix(y, top + dy * .5, focus) + 62 * (1 - a0), f, wine,
          a0, 0, mix(-.084, -.043, focus));
}
void codeSample(Draw &d, Flow c) {
  F t = c.t, k = s(14.92, 15.46, t) * (1 - s(18.93, 19.52, t));
  if (k <= .001)
    return;
  F left = T ? 92 : 971;
  F y = T ? 371 : 289;
  F head = T ? 113 : 105;
  F fs = T ? 41 : 39;
  F dy = fs * 1.56;
  F base = y + (T ? 158 : 172);
  d.save();
  d.move(0, 87 * (1 - k));
  d.txt("It’s still React.", left, y, head, aubergine, k, 0, -.063, 0, T ? 893 : 855);
  F length = T ? 890 : 825;
  d.line(left, y + head * .916, left + length, y + head * .916, 0xcca69e, 1.3, k);
  using Pair = pair<string, U>;
  U fn = 0x74507f;
  U var = aubergine;
  vector<vector<Pair>> lines = {
      {{"const ", wine}, {"[i, set] = ", var}, {"useState", fn}, {"(0)", var}},
      {{"const ", wine}, {"title = data.records[i]", var}},
      {{"const ", wine}, {"next = () ", var}, {"=>", wine}},
      {{"  set", fn}, {"((i + 1) % data.records.length)", var}},
      {{"return ", wine}, {"<button ", var}, {"onClick", fn}, {"={next}>", var}},
      {{"  {title}", wine}},
      {{"</button>", var}}};
  for (int j = 0; j < 7; j++) {
    F a = ride(15.13 + .162 * j, 15.71 + .162 * j, t) * k;
    if (a < .002)
      continue;
    F xx = left;
    F yy = base + j * dy + (j > 3 ? dy * .24 : 0) + 18 * (1 - a);
    for (auto &token : lines[j])
      xx += span(d, token.first, xx, yy, fs, token.second, a, 2, -.02);
  }
  d.restore();
}
