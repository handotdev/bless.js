#pragma once
void race(Draw &d) {
  F x = d.x, y = d.y, t = d.t, arr = out(6.91, 7.65, t), leave = e(9.66, 10.06, t);
  d.base(0x0d080f);
  d.haze(.12 * W, .05 * H, 1500, 1110, 0x720f26, .49);
  d.haze(W, .78 * H, W * .94, 644, 0x58071e, .47);
  F l = T ? 106 : 199, r = W - l, wd = r - l;
  F y1 = T ? 970 : 549, y2 = T ? 1242 : 741;
  F ym = T ? 551 : 254;
  d.save();
  d.pivot(x, y, 1 + .078 * (1 - arr) - .031 * (t - 8.18) + leave * .55, leave * -.042);
  d.move(0, -leave * 266);
  d.haze(l, ym, 700, 530, 0xde1a33, .215);
  for (int i = 0; i < 95; i++)
    for (int j = 0; j < 3; j++) {
      F px = l + wd * i / 94., py = y1 - 207 + j * 39;
      if (i % 3 == 1 && j == 2)
        d.dot(px, py, 1, 0xe9c2b7, .14);
    }
  F main = out(6.965, 7.682, round(t * 60.) / 60.);
  F left = T ? x : l, ny = ym + (T ? -70 : 0), sz = T ? 310 : 270;
  string val = to_string(min(95, int(floor(95 * main + .5)))) + "%";
  d.save();
  F startX = T ? x : l;
  F ypos = ny + 104 * (1 - main);
  d.typepath(val, startX, ypos, sz, 0, -.079, T ? .5 : 0, T ? 864 : 652);
  d.mask();
  d.linear(0, ypos - sz * .44, 0, ypos + sz * .49,
           {{0, 0xffebc5}, {.42, 0xff8873}, {.86, 0xff3049}, {1, 0xe9003a}});
  d.restore();
  F labelY = ym + (T ? 185 : 0), labelX = T ? x : l + 713;
  F labelTurn = out(7.11, 7.73, t);
  if (T)
    d.txt("lower response time", x, labelY + (1 - labelTurn) * 96, 85, cream, labelTurn, 1, -.058,
          .5, 896);
  else {
    d.txt("lower", labelX + 97 * (1 - labelTurn), ym - 57, 112, cream, labelTurn, 1, -.054, 0);
    d.txt("response time", labelX + 132 * (1 - labelTurn), ym + 54, 112, cream, labelTurn, 1, -.054,
          0, 840);
  }
  F alpha = s(7.09, 7.52, t);
  for (int i = 0; i <= 20; i++) {
    F xx = l + wd * i / 20.;
    d.line(xx, y1 - 24, xx, y2 + 88, 0xffac9b, 1.04, (i % 5 == 0 ? .145 : .057) * alpha);
  }
  for (int row : {0, 1}) {
    F yy = row ? y2 : y1, tt = row ? 7.37 : 7.23;
    F reveal = s(tt - .13, tt + .23, t);
    if (reveal < .001)
      continue;
    F rW = (row ? 1 : .6895 / 15.26662) * wd;
    F progress = row ? s(7.35, 8.61, t) : out(7.24, 7.63, t);
    F size = T ? 47 : 46;
    F head = yy - (T ? 81 : 64);
    F bar = T ? 56 : 46;
    F shift = (1 - reveal) * 27;
    if (!row)
      d.mark(l + 24, head + shift, 48, 0xff4f61, reveal);
    d.txt(row ? "Next.js App Router" : "Vessel", l + (row ? 0 : 69), head + shift, size,
          row ? 0xecd6d0 : cream, reveal, 1, -.041, 0, T ? 544 : 720);
    d.txt(row ? "15.27 ms" : "0.69 ms", r, head + shift, T ? 46 : 51, row ? cream : 0xff7c74,
          reveal, 0, -.05, 1);
    d.box(l, yy, wd, bar, 6, 0xffada1, .069 * reveal);
    F end = progress * rW;
    if (end < 1)
      continue;
    d.save();
    d.roundPath(l, yy, end, bar, 5);
    d.mask();
    if (row) {
      d.linear(l, yy, l + end, yy, {{0, 0x63353e}, {.47, 0x9f696d}, {1, 0xe5b8ab}});
      for (int i = 0; i < wd / 11 + 2; i++)
        d.line(l + i * 11, yy + bar, l + i * 11 + 18, yy, 0x331621, 1.8, .19);
    } else
      d.linear(l, yy, l + end, yy, {{0, 0xff204e}, {.6, 0xff4845}, {1, 0xffc794}});
    d.restore();
    F tip = progress < .999 ? .95 : .22;
    if (!row)
      d.haze(l + end * .6, yy + bar * .54, 160, 115, 0xff3023, .25);
    d.flare(l + end - 1, yy + bar * .5, row ? 155 : 138, tip);
  }
  F foot = T ? y2 + 182 : y2 + 133;
  if (T) {
    d.mono("Fresh HTML  /  Median response time", x, foot, 33, 0xffcec2, alpha, .5, 860);
    d.mono("Standalone  ·  Linux ARM64  ·  32 clients", x, foot + 52, 30, 0xe1b7b7, alpha, .5, 910);
  } else {
    d.mono("Fresh HTML  /  Median response time", l, foot, 28, 0xe8bdb9, alpha, 0);
    d.mono("Standalone  ·  Linux ARM64  ·  32 clients", r, foot, 28, 0xe8bdb9, alpha, 1);
  }
  d.restore();
}
void analog(Draw &d, F x, F y, F w, F t) {
  // Record sleeve and spinning LP from the native form study.
  F q = out(10.24, 11.32, t);
  F R = w * .481;
  F dx = x + (.11 + .365 * q) * w;
  d.haze(dx, y + .61 * w, w * .75, w * .187, 0x59192a, .235);
  d.save();
  d.move(dx, y);
  d.turn(t * .92);
  d.circle(0, 0, R);
  d.save();
  d.mask();
  d.linear(-R, -R, R, R,
           {{0, 0x392231},
            {.28, 0x180f18},
            {.44, 0x45323b},
            {.58, 0x17101a},
            {.78, 0x34202a},
            {1, 0x0a0912}});
  d.restore();
  for (int i = 0; i < 77; i++) {
    d.circle(0, 0, R * (.355 + i * .00814));
    d.stroke(0xffd2be, .8, rnd(i) * .24);
  }
  d.dot(0, 0, R * .32, 0xec3c45);
  d.dot(0, 0, R * .056, 0x35141a);
  d.dot(0, 0, R * .026, 0xffdabf);
  d.restore();
  d.haze(x, y + w * .45, w * .816, w * .275, 0x481327, .19);
  d.save();
  d.pivot(x, y, 1, .057 * (1 - q) - .059 + .018 * cos(t * 2));
  d.roundPath(x - w * .5, y - w * .5, w, w, 4);
  d.mask();
  d.photo(sleeve, x - w * .5, y - w * .5, w, w);
  d.restore();
}
void zero(Draw &d) {
  F x = d.x, y = d.y, t = d.t;
  F in = out(10., 10.72, t), le = e(12.57, 13.04, t);
  d.linear(0, 0, W, H, {{0, 0xfff8e9}, {.57, 0xffe7d8}, {1, 0xf9afa7}});
  d.haze(W * .68, H * .19, 1220, 720, 0xfffefa, .64);
  d.haze(0, H, 900, 720, 0xef6352, .30);
  d.save();
  d.pivot(x, y, (1.0 + .114 * (1 - in) - .038 * (t - 11.4)), .036 * (1 - in));
  F head = T ? 406 : 179;
  d.txt("Server-first.", x, head + (1 - in) * 64, T ? 114 : 119, ink, in * (1 - le), 0, -.069, .5,
        W * .864);
  F sub = out(10.086, 10.812, t);
  d.txt("Zero JavaScript by default.", x, head + (T ? 125 : 113) + (1 - sub) * 58, T ? 64 : 72,
        0x7f2130, sub * (1 - le), 1, -.051, .5, W * .86);
  F left = T ? x : W * .29, right = T ? x : W * .716;
  F value = out(10.13, 10.92, t);
  F readY = (T ? 765 : 611) + 140 * (1 - value);
  d.save();
  d.move((x - right) * le, (y - readY) * le);
  d.pivot(right, readY, .75 + .25 * punch(10.16, 10.89, t));
  d.typepath("0 B", right, readY, T ? 312 : 374, 0, -.096);
  d.mask();
  d.alpha(value);
  d.linear(right - 260, readY - 72, right + 150, readY + 174,
           {{0, 0x810d35}, {.5, 0xc51037}, {.89, 0xff4140}, {1, 0xff964b}});
  d.restore();
  d.mono("Browser JavaScript", right, readY + (T ? 155 : 196), T ? 36 : 37, 0x61182e,
         value * (1 - s(12.48, 12.75, t)));
  F vis = out(10.24, 10.82, t);
  F side = T ? 307 : 356;
  F cy = (T ? 1174 : 584) + 100 * (1 - vis);
  F ay = cy + (T ? 233 : 251);
  d.save();
  d.move(-340 * (1 - vis) - (T ? 0 : W * .72) * le, (T ? 1131 : 0) * le);
  analog(d, left - .22 * side, cy, side, t);
  F press = g((t - 11.711) / .066), saved = s(11.695, 11.92, t);
  d.save();
  d.pivot(left, ay, 1 - .085 * press + .029 * g((t - 11.85) / .085));
  d.box(left - 194, ay - 47, 388, 94, 47, tint(0x220e18, 0xa50d31, saved));
  d.txt(saved < .48 ? "Save" : "Saved", left + 18 * saved, ay, 42, cream, 1, 1, -.04);
  if (saved > 0) {
    d.begin(left - 95, ay - 1);
    d.to(left - 84, ay + 10);
    d.to(left - 64, ay - 12);
    d.stroke(cream, 5, saved);
  }
  d.restore();
  d.restore();
  F q = e(10.94, 11.59, t), a = s(10.99, 11.28, t) * (1 - s(12.13, 12.5, t));
  if (a > 0) {
    d.save();
    d.alpha(a);
    d.arrow(left + 111 + (1 - q) * 363 + (1 - a) * 118, ay + 14 + 149 * (1 - q) + 46 * (1 - a),
            1.03, press);
    d.restore();
  }
  d.restore();
}
struct Row {
  string label, value, other;
  F portion;
};
const vector<Row> metrics = {{"Save form JS", "0 B", "136,735 B", 0.0},
                             {"First interaction", "65.6 ms", "296.3 ms", .2213},
                             {"Server memory", "46.7 MiB", "408.8 MiB", .1143},
                             {"Rebuild", "0.91 s", "2.85 s", .3198},
                             {"CPU per request", "37 µs", "690.5 µs", .0536},
                             {"First HTML", "24.9 ms", "259 ms", .0961},
                             {"Clean build", "1.34 s", "3.19 s", .419},
                             {"Response time", "0.69 ms", "15.27 ms", .0452},
                             {"Edit to paint", "26.9 ms", "42.8 ms", .6282},
                             {"Dev startup", "489 ms", "1,119 ms", .437},
                             {"Navigation", "32.3 ms", "39.8 ms", .811},
                             {"Fresh HTML · Mac", "0.86 ms", "14.21 ms", .061}};
void plate(Draw &d, int idx, F t, F op) {
  auto row = metrics[idx];
  bool alt = idx == 0;
  U main = alt ? 0xa40634 : 0xff725e, body = alt ? 0x2d0e1d : 0xffede1,
    minor = alt ? 0x651c2e : 0xe3a4a0;
  d.save();
  d.clip(-294, -181, 588, 362);
  if (alt)
    d.linear(-285, -178, 284, 170, {{0, 0xfff8ea}, {1, 0xffc5b4}});
  else
    d.linear(-277, -170, 245, 184, {{0, 0x370c1d}, {.72, 0x180810}, {1, 0x250b13}});
  d.rect(-294, -181, 588, 1.6, alt ? ice : 0x8a3a44);
  d.rect(-294, -181, 1.1, 362, alt ? ice : 0x7f2837);
  F inside = alt ? s(13.0, 13.44, t) : 1;
  F match = alt ? 1 - e(13., 13.48, t) : 0;
  d.txt(row.label, -249, -124, 35, body, .97 * inside, 1, -.042, 0, 493);
  F size = mix(90, T ? 54 : 105, match);
  d.txt(row.value, mix(-250, -d.measure(row.value, size, 0, -.059) * .5, match), mix(-32, 0, match),
        size, main, 1, 0, -.059, 0, 493);
  d.alpha(inside);
  d.mark(-239, 72, 26, main);
  d.txt("Vessel", -209, 72, 25, body, 1, 1, -.035, 0);
  d.txt("Next.js", -247, 119, 25, minor, 1, 1, -.035, 0);
  d.txt(row.other, 248, 120, 24, minor, .9, 2, 0, 1, 147);
  F f = out(13.17 + idx * .046, 13.92 + idx * .046, t);
  d.rect(-116, 111, 201 * f, 16, minor, .55);
  if (idx)
    d.rect(-116, 63, max(0., 201 * f * row.portion), 17, main);
  else
    d.dot(-114, 72, 4, main);
  d.rect(-294, -181, 588, 362, 0x150711, 1 - op);
  d.restore();
}
void wall(Draw &d) {
  F x = d.x, y = d.y, t = d.t;
  d.base(0x12060e);
  F pull = out(13., 14.32, t), zoom = e(14.59, 15.095, t);
  F z = exp(mix(log(T ? 5.5 : 3.36), log(T ? .877 : .896), pull) + zoom * 1.52);
  F slide = s(13.11, 14.75, t);
  F shift = 404 * slide;
  F shiftY = 219 * slide;
  d.save();
  d.move(x, y);
  d.turn((T ? .065 : .085) * pull - .16 * zoom);
  d.scale(z);
  d.move(-shift, -shiftY);
  for (int row = -5; row <= 5; row++)
    for (int i = -5; i <= 5; i++) {
      int val = ((row * (T ? 2 : 4) + i) % 12 + 12) % 12;
      F xx = 614 * i - 36 * tanh((F)row) * (1 - slide);
      F yy = row * 387;
      F cx = xx - shift;
      F edge = abs(cx) / 1460;
      if (abs(cx * z) > x + 440 * z + 216 || abs((yy - shiftY) * z) > y + 380 * z + 208)
        continue;
      F depth = 1 - .13 * edge * edge * pull;
      d.save();
      d.move(xx, yy - (1 - pull) * (i % 2) * 183);
      CGContextConcatCTM(d.c, CGAffineTransformMake(depth, -.012 * cx / 600, 0, 1, 0, 0));
      plate(d, val, t, 1 - .43 * sq(edge) - .18 * sq((yy - shiftY) * z / y));
      d.restore();
    }
  d.restore();
  d.haze(-W * .15, y, W * .6, H * 1.2, 0x550619, .29);
  d.haze(W * 1.1, y, W * .5, H * 1.14, 0x460924, .26);
}

Pt orbit(F theta, F spin, F radius, F phase, int j) {
  F a = PI * j / 3 + spin;
  F x = radius * cos(theta), y = radius * .353 * sin(theta);
  F f = 1 + phase * .29 * sin(theta);
  return {f * (x * cos(a) - y * sin(a)), f * (x * sin(a) + y * cos(a))};
}
void atom(Draw &d, F x, F y, F r, F t) {
  F entry = 1 - e(14.78, 15.62, t);
  F spin = entry * 1.48 + .072 * sin((t - 15.3) * 1.2) - .05;
  d.save();
  d.move(x, y);
  d.haze(0, 0, r * 1.44, r * 1.34, 0xff1438, .226);
  d.save();
  d.blend();
  for (int j = 0; j < 3; j++) {
    for (int f = 0; f < 31; f++) {
      F z = r * (.96 + .08 * rnd(f) + g((t - 15.) / .23) * .5 * rnd(f + 23));
      for (int k = 0; k <= 144; k++) {
        F v = k / 144. * tau;
        auto p = orbit(v, spin + .041 * (rnd(f + 80) - .5), z, entry, j);
        if (k == 0)
          d.begin(p.x, p.y);
        else
          d.to(p.x, p.y);
      }
      d.close();
      d.stroke(f % 3 == 0 ? 0xffa460 : 0xf51931, max(.4, r * (f % 4 ? .006 : .045)), .145);
    }
    F ang = t * 3.4 + j * 3.4;
    auto tip = orbit(ang, spin, r, entry, j);
    for (int i = 0; i < 147; i++) {
      auto p = orbit(ang - .012 * i, spin, r, entry, j);
      d.dot(p.x, p.y, (1 - i / 155.) * .026 * r, 0xffab78, .37 * (1 - i / 148.));
    }
    d.flare(tip.x, tip.y, r * .437, .86);
  }
  d.restore();
  d.haze(0, 0, r * .55, r * .51, 0xff4521, .93);
  d.radial(-r * .023, -r * .03, r * .208, r * .211,
           {{0, 0xfffce4}, {.58, 0xffb06e}, {.82, 0xff4534}, {1, 0xff1045, 0}});
  d.restore();
}
void react(Draw &d) {
  F x = d.x, y = d.y, t = d.t;
  F first = out(14.9, 15.58, t), shift = e(15.81, 16.42, t), exit = e(18.63, 19.07, t);
  d.base(0x0e0710);
  d.haze(x, H * .59, 1200, 986, 0x5e0c25, .63);
  d.haze(0, H, 1000, 881, 0x900a24, .34 * shift);
  dust(d, t, .84, 0, -32);
  F head = T ? 414 : 184, iconX = T ? x : x - 460;
  F a = mix(x, iconX, shift), b = mix(y - (T ? 124 : 111), T ? head : head + 1, shift);
  d.save();
  d.pivot(x, y, 1 + .51 * (1 - first) - .071 * (t - 15.72) + .054 * shift - .42 * exit,
          -exit * .27);
  atom(d, a, b, mix(T ? 342 : 300, T ? 112 : 88, shift), t);
  F f = out(15.11, 15.74, t);
  F ty = mix(y + (T ? 362 : 310), T ? head + 201 : head, shift) + (T ? 20 : 144) * sin(PI * shift);
  d.lit("It’s still React.", mix(x, T ? x : x + 111, shift), ty + 65 * (1 - f),
        mix(151, T ? 106 : 111, shift), T ? 929 : 1535, f, 0xffbbb0);
  if (t > 15.86) {
    F q = out(15.95, 16.69, t);
    F codeX = x - (T ? 410 : 502), yy = max((T ? 836 : 367) + 110 * (1 - q), ty + 219),
      fs = T ? 50 : 61, dy = fs * (T ? 1.62 : 1.44);
    U accent = 0xff7787, pale = 0xffdec8, tag = 0xffb175, plum = 0xffc4de;
    using Span = pair<string, U>;
    vector<vector<Span>> code = {
        {{"const ", accent},
         {"[n, setN] ", cream},
         {"= ", plum},
         {"useState", tag},
         {"(", pale},
         {"0", 0xff8f87},
         {")", pale}},
        {{"return ", accent}, {"<button", tag}},
        {{"  onClick", tag},
         {"={() ", pale},
         {"=> ", accent},
         {"setN", 0xffcb7f},
         {"(n + 1)}", pale}},
        {{">", accent}, {"Count ", cream}, {"{n}", plum}, {"</button>", accent}}};
    for (int j = 0; j < 4; j++) {
      F l = out(16.17 + .093 * j, 16.71 + .093 * j, t);
      if (l < .008)
        continue;
      F yy2 = yy + dy * j + dy * .30 * (j > 0) + 55 * (1 - l);
      F cx = codeX;
      if (j == 0 || j == 2) {
        F light = j == 0 ? g((t - 16.87) / .48) : g((t - 18.03) / .28);
        d.haze(x, yy2 - fs * .37, T ? 657 : 885, 100, 0xce2548, .34 * light);
      }
      for (auto &span : code[j]) {
        F adv = d.typepath(span.first, cx, yy2, fs, 2, -.023, 0, 1e5, true);
        d.fill(span.second, l);
        cx += adv;
      }
    }
    if (t > 16.62) {
      F k = punch(16.67, 17.35, t), J = g((t - 18.01) / .073);
      F btnY = T ? 1347 : 861;
      F btnX = x;
      F clk = s(17.998, 18.23, t);
      F z = k * (1 - .092 * J + .047 * g((t - 18.15) / .083));
      if (z > .001) {
        d.save();
        d.move(btnX, btnY);
        d.scale(z);
        d.haze(0, 0, 520, 231, 0xef1733, .38);
        d.save();
        d.roundPath(-225, -77, 450, 154, 77);
        d.mask();
        d.linear(0, -77, 0, 77, {{0, 0xff9172}, {.1, 0xff634c}, {.69, 0xec2444}, {1, 0x9e0b30}});
        d.haze(55, -61, 157, 65, 0xffedc1, .41);
        d.restore();
        d.roundPath(-225, -77, 450, 154, 77);
        d.stroke(0xffc08b, 2.7, .68);
        d.txt("Count", -33, 0, 63, cream, .99, 1, -.05);
        d.save();
        d.clip(54, -46, 101, 92);
        d.txt("0", 105, -100 * clk, 68, cream);
        d.txt("1", 105, 100 - 100 * clk, 68, cream);
        d.restore();
        d.restore();
      }
      F click = s(17.12, 17.91, t);
      if (t > 17.115) {
        d.save();
        d.alpha(s(17.12, 17.44, t) * (1 - exit));
        d.arrow(btnX + 154 + (1 - click) * 515 + exit * 250, btnY + 20 + (1 - click) * 235, 1.42,
                J);
        d.restore();
      }
    }
  }
  d.restore();
}
