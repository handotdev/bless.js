
// A moving, projected height field of contours, with a current threading the valley.
void ship(Draw &d) {
  F x = d.x, y = d.y, t = d.t, delta = t - 23;
  F lift = out(22.997, 24.34, t), end = e(25.56, 26.135, t);
  F horizon = H * (T ? .589 : .656) + .069 * H * (1 - lift) - 24 * (t - 24.);
  F ox = x + 34 * cos(t * 2.2), sun = (T ? 233 : 194) + 277 * (1 - lift) + 15 * sin(1.5 * t);
  F sy = horizon + 95 - 129 * lift;
  d.linear(0, 0, 0, horizon + 125,
           {{0, 0x100610}, {.38, 0x2b071a}, {.66, 0x89142b}, {.84, 0xea2b37}, {1, 0xff995d}});
  d.haze(ox, sy, sun * 4.95, sun * 3.5, 0xff4929, .84);
  d.haze(ox, sy, sun * 2.75, sun * 2.29, 0xff9c4a, .92);
  d.haze(ox, sy, sun * 1.59, sun * 1.58, 0xffdd77, .8);
  dust(d, t, 1, 147, -46, 19);
  d.save();
  d.circle(ox, sy, sun);
  d.mask();
  d.linear(ox, sy - sun, ox, sy + sun, {{0, 0xffc65a}, {.46, 0xfff4cd}, {.72, ice}, {1, 0xffb33d}});
  d.restore();
  d.haze(ox, sy + sun * .2, sun * 1.51, sun * 1.33, 0xfffae0, .68);
  F movement = 14.5 * delta + 12.1 * lift + 17 * end;
  auto curve = [&](F z) {
    F a = 3.76 * sin(z * .158 + movement * .069) + 1.42 * sin(.277 * z + movement * .122);
    return a - .62 * sin(movement * .068);
  };
  F height = (T ? 10.8 : 7.72) + 2.77 * lift;
  F scale = T ? 1064 : 1183;
  for (int slice = 232; slice >= 0; slice--) {
    F ll = (slice + 1 - fr(movement / .68));
    F z = 6.5 + ll * .68, Z = z + movement;
    F f = scale / z;
    F dist = pow(z / 164., .90), cx = ox + curve(z) * f;
    F ry = horizon + height * f;
    F reach = 3.6 + 1.41 * sin(Z * .066) + .69 * cos(Z * .102);
    auto yy = [&](F pos) {
      F wx = (pos - ox) / f;
      F side = wx > curve(z) ? 1 : -1;
      F h = abs(wx - curve(z)) - reach;
      F fade = s(0, 21, h);
      F shape = .345 * sin(Z * .239 + side * .8 + wx * .164) +
                .218 * sin(.146 * Z - .368 * wx + side * 1.55) + .19 * cos(.472 * Z + .474 * wx) +
                .112 * cos(.673 * wx - .73 * Z);
      F elev = (.36 + .54 * fade) * min(28., max(0., h)) * (1.14 + .72 * shape) + .21;
      return ry - elev * f;
    };
    F r1 = reach * f;
    U land = tint(0x100718, 0xff7149, dist * dist * .77 + .049);
    U rim = tint(0xe50e43, 0xff9956, dist);
    int step = 9;
    d.begin(-9, yy(-9));
    for (int i = 0; i < W + step; i += step)
      d.to(i, yy(i));
    d.to(W + 8, H + 12);
    d.to(-9, H + 12);
    d.close();
    d.fill(land);
    d.begin(-9, yy(-9));
    for (int i = 0; i < W + step; i += step)
      d.to(i, yy(i));
    d.stroke(rim, max(1., f * .026), .89 - .43 * dist);
    if (ry > H + 10)
      continue;
    d.line(cx - r1, ry, cx + r1, ry, 0xfc3344, max(2., .058 * f), .94);
    for (int k = 0; k < 6; k++) {
      F shift = 2 * rnd(int(floor(movement / .68)) + slice * 73 + 17 * k) - 1;
      F lightW = r1 * (.022 + .31 * rnd(slice * 21 + k));
      d.line(cx + r1 * shift * .73 - lightW, ry - 1, cx + r1 * shift * .73 + lightW, ry - 1,
             0xffdd85, max(1., f * .025), .8);
    }
  }
  // Project the luminous filaments of the river back to the sun.
  d.save();
  d.blend();
  for (int i = 0; i < 164; i++) {
    F k = rnd(i * 29 + 1), p = k * 2 - 1;
    F start = fr(rnd(17 * i + 2) + t * (.35 + .36 * rnd(i + 8)));
    F a = i < 76 ? .012 : start, b = i < 76 ? 1.12 : min(1.13, a + .03 + .23 * rnd(i + 35));
    for (int j = 0; j <= 102; j++) {
      F h = mix(a, b, j * .00980392157), z = height * scale / ((H - horizon) * h + 56),
        Z = z + movement, f = scale / z;
      F sw = 3.6 + 1.41 * sin(Z * .066) + .69 * cos(Z * .102);
      F X = ox + (curve(z) + sw * (p * .96 + .058 * cos(h * 26 + k * 16 + t * 6))) * f;
      F Y = horizon + height * f;
      if (j == 0)
        d.begin(X, Y);
      else
        d.to(X, Y);
    }
    d.stroke(i < 40       ? 0xe81425
             : i % 4 == 0 ? 0xffc884
                          : 0xfa372d,
             i < 40 ? 23 : 1 + 3.1 * rnd(i + 5), i < 40 ? .12 : .76);
  }
  d.restore();
  d.haze(ox, horizon + 11, 1200, 359, 0xff4b1d, .36);
  d.haze(ox, horizon + 72, 390, 210, 0xffd483, .51);
  d.flare(ox, horizon + 59, 867, .82);
  dust(d, t, .66, 36, -145, 6);
  F startY = (T ? 523 : 260) + 55 * (1 - lift);
  d.haze(x, startY, 1160, 598, 0x140319, .55);
  for (int i = 0; i < 2; i++) {
    F k = out(23.05 + i * .13, 23.69 + i * .13, t);
    F Y = startY + (i - .5) * (T ? 179 : 177) + 117 * (1 - k) - end * 405;
    d.save();
    d.pivot(x, Y, 1 + (1 - k) * .218 + (t - 24.3) * .024);
    d.lit(i ? "with Vessel." : "Ship it", x, Y, T ? 176 : 194, T ? 918 : 1510,
          s(23.03 + i * .13, 23.40 + i * .13, t) * (1 - end), 0xffc9a4);
    d.restore();
  }
  if (end > 0) {
    d.haze(ox, horizon, sun * 8, sun * 7, 0xffcd91, .93 * end);
    d.flare(ox, horizon, 647 + 709 * end, end);
  }
}
void endcard(Draw &d) {
  F x = d.x, y = d.y, t = d.t, Z = out(26, 26.64, t), hit = g((t - 28.66) / .061);
  d.base(0x11070f);
  d.haze(x, y, W * .84, H * .69, 0x4c0f23, .66);
  d.haze(x, H + 128, W * .75, H * .44, 0x9e0928, .73);
  breeze(d, t, H * (T ? .927 : .998), 1, T ? 374 : 284, .68, 115, -.067);
  dust(d, t, .56, 30, -37, 7);
  d.haze(x, 0, W * .59, 522, 0x790f28, .31);
  d.save();
  d.pivot(x, y, 1 + (1 - Z) * .25 - .006 * (t - 27.3));
  F by = T ? 515 : 223;
  F change = out(28.63, 29.4, t);
  F z = T ? 1.09 : 1.0;
  d.save();
  d.move(x, by + (1 - Z) * 88);
  d.scale(z * (1 + .12 * change));
  d.alpha(Z);
  d.haze(-198, 4, 299, 250, 0xff2028, .22 + .29 * change);
  d.save();
  d.fit(logo, -194, 0, 142);
  d.mask();
  d.linear(-196, -66, -167, 77, {{0, 0xff3f55}, {.46, 0xff6b61}, {.78, 0xff9353}, {1, 0xffefae}});
  d.restore();
  d.fit(word, 86, 0, 355);
  d.fill(cream);
  d.restore();
  F step = out(26.08, 26.78, t), yy = T ? 870 : 458;
  if (T) {
    d.lit("Ask your agent", x, yy - 68 + (1 - step) * 69, 120, 899, step);
    d.lit("to get started.", x, yy + 65 + (1 - step) * 94, 120, 899, step);
  } else
    d.lit("Ask your agent to get started.", x, yy + (1 - step) * 88, 105, 1580, step);
  F q = out(26.26, 26.79, t);
  F py = (T ? 1227 : 699) + 50 * (1 - q);
  if (q > .001) {
    F width = T ? 933 : 1294, height = T ? 244 : 212;
    d.save();
    d.move(x, py);
    d.scale(1 - .04 * (1 - q) - .014 * hit);
    F left = -width / 2;
    d.alpha(q);
    d.haze(0, 40, width * .88, 361, 0xff2236, .058 + .12 * change);
    d.box(left, -height / 2, width, height, 44, 0x210d18, .98);
    d.roundPath(left, -height / 2, width, height, 44);
    d.stroke(tint(0xa15a61, 0xffb392, change), 2 + hit * 4, .92);
    F fs = T ? 42 : 53;
    F lineX = left + (T ? 45 : 84);
    F typed = u(26.50, 28.14, t);
    string s1 = "Start a Vessel app using", s2 = "https://vesseljs.com/start.md";
    int n = round(typed * (s1.size() + s2.size()));
    string a = s1.substr(0, n), b = s2.substr(0, max(0, n - int(s1.size())));
    F y1 = -.32 * fs, y2 = 1.05 * fs;
    F advance = 0;
    if (a.size()) {
      advance = d.typepath(a, lineX, y1, fs, 2, -.03, 0, 1e5, true);
      d.fill(cream);
    }
    if (b.size()) {
      advance = d.typepath(b, lineX, y2, fs, 2, -.03, 0, 1e5, true);
      d.fill(0xff947e);
    }
    if (t < 28.65)
      d.rect(lineX + advance + 4, (b.size() ? y2 : y1) - fs * .8, 4, fs * .9, 0xff785f,
             .73 + .27 * sin(19 * t));
    F bt = width * .5 - (T ? 93 : 111);
    d.save();
    d.move(bt, 0);
    d.scale(1 - .13 * hit);
    d.dot(0, 0, T ? 51 : 57, tint(0xf64451, 0xffbd8a, change));
    if (t < 28.65) {
      d.begin(0, 24);
      d.to(0, -21);
      d.move(0, 0);
      d.begin(-21, 0);
      d.to(0, -21);
      d.to(21, 0);
      d.stroke(cream, 6);
    } else {
      d.begin(-23, 0);
      d.to(-6, 16);
      d.to(25, -17);
      d.stroke(0x531120, 7);
    }
    d.restore();
    d.restore();
  }
  if (change > 0)
    d.flare(x, by + (T ? 109 : 108), 550, .43 * g((t - 28.77) / .211));
  d.restore();
}
