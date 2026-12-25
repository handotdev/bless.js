#pragma once
// Keep the sleeve on the table. Printed inserts slide behind the front cover.
void insertPage(Draw &d, F x, F y, F size, F angle, int id) {
  d.save();
  d.move(x, y);
  d.turn(angle);
  d.scale(size / 600);
  sleeveShadow(d, 600, .34);
  U co = id ? 0x592e33 : 0x29161e;
  d.rect(-300, -300, 600, 600, id ? 0xf5cea9 : 0xfff7df);
  d.rect(-300, 295, 600, 5, 0x491118, .23);
  d.mono(id ? "02   RUNTIME" : "01   APPLICATION", -251, -240, 24, co, 1, 0);
  d.line(-251, -187, 251, -187, co, 1.3);
  d.txt(id ? "Blood + V8" : "Runout Records", -249, -98, 65, co, 1, 1, -.043, 0, 511);
  if (!id) {
    vector<string> names = {"page.tsx", "app.css", "blue-hour.svg", "after-rain.svg"};
    for (int j = 0; j < 4; j++) {
      d.mono(names[j], -249, 26 + j * 61, 27, co, .82, 0);
      d.line(-249, 55 + j * 61, 244, 55 + j * 61, co, 1, .31);
    }
  } else {
    for (int j = 0; j < 36; j++) {
      F a = PI * j / 36;
      d.line(220 * cos(a), 124 + 96 * sin(a), -220 * cos(a), 124 - 96 * sin(a), co, 1.4);
    }
  }
  d.restore();
}
void edition(Draw &d, F x, F y, F width, F angle) {
  d.save();
  d.move(x, y);
  d.turn(angle);
  d.scale(width / 600);
  sleeveShadow(d, 600, .4);
  d.save();
  d.clip(-300, -300, 600, 600);
  d.linear(-300, -255, 221, 300, {{0, 0xc01c38}, {.49, wine}, {1, 0x930e30}});
  U tan = 0xffdda7, white = 0xffeed8;
  // A two-colour linocut of the actual opening. The central river doubles as
  // a path to the record's spindle hole.
  d.dot(0, -17, 148, tan);
  for (int j = 0; j <= 86; j++) {
    F q = j / 86., Y = -36 + q * 350;
    F bend = sin(1.3 - 8.4 * q) * q * 130;
    F gap = 4 + q * q * 91;
    for (int k : {-1, 1}) {
      for (int i = 0; i <= 78; i++) {
        F a = i / 78., xx = bend + k * (gap + a * 553),
          yy = Y - (1.02 - .83 * q) * (146 * sqrt(a) + 46 * sin(9 * a + .9 * q + 2 * k) * a +
                                       23 * sin(a * 19.3 + k * .35 - q * 2) * a);
        if (!i)
          d.begin(xx, yy);
        else
          d.to(xx, yy);
      }
      d.stroke(tan, 1.56, .9);
      F a = bend + k * gap;
      d.begin(a, Y + .71);
      d.to(a, Y + 22);
      d.to(k * 371, Y + 39);
      d.to(k * 364, Y - 55);
      d.close();
      d.fill(j < 52 ? 0xa21031 : 0x9f1030);
    }
  }
  for (int k = -9; k <= 9; k++) {
    F n = k / 9.;
    for (int j = 0; j <= 92; j++) {
      F q = j / 92., xx = sin(1.30 - 8.4 * q) * q * 130 + n * (4 + q * q * 91);
      F yy = -36 + q * 350;
      if (!j)
        d.begin(xx, yy);
      else
        d.to(xx, yy);
    }
    d.stroke(tan, 1.6, .84);
  }
  d.dot(0, -17, 71, white);
  d.mark(0, -17, 84, wine);
  d.txt("Runout Records", -260, -232, 50, white, 1, 0, -.06, 0, 413);
  d.mono("01", 258, -232, 28, white, 1, 1);
  d.line(-259, -187, 259, -187, white, 1.45, .73);
  d.save();
  d.move(180, 237);
  d.turn(-.047);
  d.rect(-89, -39, 178, 76, 0xffefd8);
  for (int i = 0; i < 52; i++)
    d.rect(-74 + i * 2.88, -25, 1 + 1.28 * rnd(i), 25, 0x28111f);
  d.mono("STANDALONE", 0, 16, 16, 0x3a0920);
  d.restore();
  d.linear(-300, 0, 300, 0,
           {{0, 0x55101d, .25},
            {.011, 0xffcdab, .11},
            {.022, 0x592233, .24},
            {.04, wine, .04},
            {.75, wine, 0},
            {1, 0x3b0817, .11}});
  d.restore();
  d.line(-300, 300, 300, 300, 0x830f2e, 4);
  d.line(-300, -299, 300, -299, 0xff8b73, 1.5, .48);
  d.restore();
}
void bundle(Draw &d, Flow c) {
  F t = c.t, x = d.x, y = d.y;
  F gather = e(19.1, 20.02, t), settle = e(20.14, 21.38, t), after = e(22.64, 23.79, t);
  F exit = after * (T ? 1900 : 1323);
  F cx = mix(x, (T ? x : W * .275), settle);
  F cy = mix(y, T ? 1198 : y, settle) + exit;
  F baseSize = T ? 369 : 474;
  F finalSize = T ? 536 : 568;
  F size = mix(baseSize, finalSize, settle);
  F spread = (1 - settle) * (T ? 295 : 494);
  Flow old = c;
  old.ax = mix(c.ax, cx - spread, gather);
  old.ay = mix(c.ay, cy - 18 * (1 - settle), gather);
  old.side = mix(c.side, size * .953, gather);
  old.rotate = mix(c.rotate, -.121 + .097 * settle, gather);
  album(d, old);
  for (int j = 0; j < 2; j++) {
    F k = glide(19.09 + .215 * j, 19.875 + .215 * j, t);
    if (k < .0001)
      continue;
    F a = cx + spread * j;
    F py = cy + (j ? 19 : -34) * (1 - settle);
    F off = 1 - k;
    insertPage(d, a + (T ? 672 : 1487) * off, py - (T ? 1581 : 287) * off, size * .96,
               (j ? .118 : .027) * (1 - settle) + off * .081 - .018, j);
  }
  F wrap = glide(20.10, 21.29, t);
  if (wrap > 0) {
    F px = cx + (1 - wrap) * (T ? 417 : 396), py = cy + (1 - wrap) * (T ? 1292 : 1180);
    F rest = -.037 - .008 * g((t - 21.30) / .09);
    edition(d, px, py, size, mix(.15, rest, wrap) + .043 * after);
  }
  F alpha = s(20.99, 21.38, t) * (1 - s(22.69, 23.29, t));
  if (alpha > 0) {
    F left = T ? 100 : 906;
    F top = (T ? 413 : 347) + 83 * (1 - ride(20.75, 21.46, t)) - after * 208;
    d.txt("One executable.", left, top, T ? 111 : 115, aubergine, alpha, 0, -.063, 0,
          T ? 887 : 875);
    F extra = s(21.02, 21.49, t) * (1 - s(22.63, 23.28, t));
    F move = (1 - extra) * 20;
    d.txt("Your app and runtime", left, top + 130 + move, 66, plum, extra, 1, -.046, 0, 869);
    d.txt("in a single binary.", left, top + 210 + move, 66, plum, extra, 1, -.046, 0, 869);
    d.mono("./runout-records", left, top + 348 + move, 51, wine, s(21.13, 21.5, t) * alpha, 0);
  }
}
void signature(Draw &d) {
  F t = d.t, x = d.x, y = d.y;
  F on = glide(22.93, 23.87, t);
  F last = glide(25.08, 26.30, t);
  F wordSize = mix(T ? 617 : 562, T ? 342 : 300, last);
  F signWidth = wordSize * (.298);
  F gap = wordSize * .09;
  F lock = wordSize + signWidth + gap;
  F subject = mix(x + (T ? 0 : 454), x, last);
  F line = mix(y + (T ? 114 : 0), T ? 524 : 245, last) + (1 - on) * 165;
  F left = subject - lock * .5;
  F posX = left + signWidth * .5;
  F center = left + signWidth + gap + wordSize * .5;
  F show = s(23.21, 23.89, t);
  if (on < .0001)
    return;
  F textAt = (T ? x : x - 411);
  F textY = y - (T ? 128 : 0) + 120 * (1 - on) - 224 * last;
  F start = s(22.98, 23.52, t) * (1 - s(25.06, 25.57, t));
  d.txt("Ship it with", textAt, textY, T ? 158 : 177, aubergine, start, 1, -.062, .5,
        T ? 882 : 832);
  d.mark(posX, line, signWidth, wine, show);
  d.fit(word, center, line, wordSize);
  d.fill(aubergine, show);
  F uline = ride(23.73, 24.37, t);
  pencil(d, left + signWidth + gap - 3, center + wordSize * .49, line + wordSize * .182, uline, 0,
         wine, start);
  if (last <= .002)
    return;
  F k = ride(25.5, 26.58, t);
  F a = s(25.68, 26.30, t);
  F titleY = (T ? 861 : 454) + 101 * (1 - k);
  if (T) {
    d.txt("Ask your agent", x, titleY - 68, 115, aubergine, a, 1, -.061, .5, 935);
    d.txt("to get started.", x, titleY + 59, 115, aubergine, a, 1, -.061, .5, 930);
  } else
    d.txt("Ask your agent to get started.", x, titleY, 101, aubergine, a, 1, -.061, .5, 1570);
  F px = x - (T ? 442 : 573);
  F yy = (T ? 1163 : 684) + (1 - k) * 94;
  F fs = T ? 42 : 55;
  F b = s(25.84, 26.51, t);
  d.save();
  d.alpha(b);
  F z = g((t - 28.82) / .069);
  d.line(px, yy - fs, px, yy + fs * 1.72, wine, 4.5);
  string s1 = "Start a Vessel app using", s2 = "https://vesseljs.com/start.md";
  F typed = s1.size() * u(26.4, 27.36, t) + s2.size() * u(27.53, 28.38, t);
  int count = round(typed + .32 * sin(typed * 1.3));
  string part1 = s1.substr(0, count), part2 = s2.substr(0, max(0, count - int(s1.size())));
  F x0 = px + fs * .77;
  F adv = span(d, part1, x0, yy, fs, aubergine, 1, 2, -.023);
  if (!part2.empty())
    adv = span(d, part2, x0, yy + fs * 1.4, fs, wine, 1, 2, -.023);
  if (t < 28.83)
    d.rect(x0 + adv + 3, yy + (part2.size() ? fs * 1.4 : 0) - fs * .8, 3, fs * .96, wine, .79);
  else {
    F p = s(28.80, 29.28, t);
    d.line(x0, yy + fs * 1.69, x0 + adv * p, yy + fs * 1.69, wine, 1.6);
  }
  d.save();
  d.move(x + (T ? 386 : 505), yy + fs * .35);
  d.scale(1 - .07 * z);
  d.roundPath(-49, -40, 98, 80, 14);
  d.stroke(wine, 2.1, .44 + .34 * z);
  d.begin(21, -13);
  d.to(21, 6);
  d.to(-20, 6);
  d.to(-9, -5);
  d.begin(-20, 6);
  d.to(-9, 17);
  d.stroke(wine, 3.5);
  d.restore();
  d.restore();
}
void demo(Draw &d) {
  Flow c(d.t);
  F t = d.t;
  if (c.enter < .99999) {
    d.save();
    d.move(0, H * (1 - c.enter) * 1.092);
    d.pivot(d.x, 0, 1, -.031 * (1 - c.enter));
    d.save();
    castShadow(d, 60, .38, 0, -7);
    d.rect(-240, 0, W + 480, H + 300, paper);
    d.restore();
    d.clip(-110, 0, W + 220, H + 230);
    d.rect(-110, 0, W + 220, H + 230, paper);
    sheet(d);
    d.line(-110, 0, W + 120, 0, 0xf9debf, 4);
    d.restore();
    d.save();
    d.move(0, H * (1 - c.enter) * 1.092);
    d.pivot(d.x, 0, 1, -.031 * (1 - c.enter));
    d.clip(-200, 0, W + 400, H + 300);
  } else {
    d.save();
    sheet(d);
  }
  if (t < 19.06)
    album(d, c);
  else if (t <= 23.86)
    bundle(d, c);
  if (t < 19.6) {
    control(d, c);
    ledger(d, c);
    codeSample(d, c);
  }
  if (t > 22.93)
    signature(d);
  d.restore();
}
