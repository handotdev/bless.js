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
  d.mono(id ? "02   RUNTIME" : "01   APPLICATION", -251, -238, 27, co, 1, 0);
  d.line(-251, -187, 251, -187, co, 1.3);
  d.txt(id ? "Blood + V8" : "React app", -249, -95, 74, co, 1, 0, -.059, 0, 490);
  if (!id) {
    vector<string> names = {"page.tsx", "app.css", "blue-hour.svg", "pick/route.ts"};
    for (int j = 0; j < 4; j++) {
      d.mono(names[j], -249, 26 + j * 61, 31, co, .82, 0);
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
  // A two-colour linocut of the shop landscape. The central river doubles as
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
#include "release.hpp"

// The same red V lifts off the front cover, signs the prompt and lands on
// the next pressing. Keep this anchor in sync with pressing::Lens::stamp.
namespace start {
void lockup(Draw &d, F t, bool imprint) {
  F x = d.x;
  F wordSize = T ? 342. : 300.;
  F signWidth = wordSize * .298;
  F center = x + wordSize * .194;
  F line = signatureY();
  F dest = x - .545 * wordSize;
  F k = glide(42.50, 43.283, t);
  F ink = s(42.66, 42.93, t);
  const release::Stage pose;
  const F sx = pose.iconX(), sy = pose.iconY();
  const F a = 0;
  if (imprint) {
    d.save();
    d.move(mix(sx, dest, k) + (T ? 62 : -45) * sin(k * PI), mix(sy, line, k) - 73 * sin(k * PI));
    d.turn(a * (1 - k));
    d.mark(0, 0, mix(pose.iconSize(), signWidth, k) + sin(k * PI) * 14, tint(wine, blush, ink));
    d.restore();
  }
  F on = ride(42.919, 43.526, t);
  if (on > .0002) {
    F appear = s(42.941, 43.363, t) * (1. - s(46.731, 47.026, t));
    d.save();
    d.clip(dest + signWidth * .58, line - wordSize * .19, wordSize * 1.12, wordSize * .42);
    d.fit(word, center - (1 - on) * 72, line, wordSize);
    d.fill(porcelain, appear);
    d.restore();
  }
}
struct Chat {
  F t, come, alpha, busy, focus, down, send, tools, base, headline;
  F left, top, w, h, b, bottom, x, fs, fsLink, inset, advance;
  string first = "Start a Vessel app using";
  string link = "vesseljs.com/start.md";
  int count1, count2;
  static int type(const string &line, F start, F end, F t, int seed) {
    if (t >= end)
      return int(line.size());
    if (t < start)
      return 0;
    // Thumb pauses at word boundaries and a longer reach for punctuation.
    F total = 0, elapsed = 0;
    int i = 0;
    vector<F> keys;
    for (char c : line) {
      F length = .64 + .72 * rnd(seed + i++);
      if (c == ' ' || c == '.' || c == '/')
        length *= 1.83;
      keys.push_back(length);
      total += length;
    }
    F target = u(start, end, t) * (total - keys.back());
    int typed = 0;
    for (auto duration : keys) {
      if (elapsed > target)
        break;
      typed++;
      elapsed += duration;
    }
    return typed;
  }
  Chat(F at) : t(at) {
    come = ride(42.896, 43.52, t);
    alpha = s(42.958, 43.308, t);
    busy = s(46.045, 46.348, t);
    focus = s(43.194, 43.352, t);
    down = g((t - 45.825) / .068);
    send = glide(45.845, 46.321, t);
    tools = 1. - s(45.861, 46.113, t);
    count1 = type(first, 43.363, 44.414, t, 31);
    count2 = type(link, 44.564, 45.38, t, 52);
    headline = (Q ? 396 : T ? 818 : 431) + 75 * (1. - ride(42.829, 43.528, t)) - send * (T ? 45 : 33);
    F wide = T ? 892 : 1214;
    w = mix(wide, T ? 785 : 915, send);
    h = mix(T ? 364 : 384, T ? 218 : 234, send);
    left = W / 2. + wide * .5 - w;
    top = (Q ? 594 : T ? 1020 : 548) + 122 * (1. - come) - (T ? 58 : 30) * send;
    bottom = top + h;
    b = bottom - (T ? 76 : 79);
    inset = mix(T ? 51 : 60, T ? 47 : 57, send);
    x = left + inset;
    base = top + mix(T ? 103 : 108, T ? 91 : 98, send);
    fs = T ? 59 : 67;
    fsLink = T ? 51 : 58;
    advance = T ? 80 : 88;
  }
};
void focusRing(Draw &d, const Chat &c) {
  F width = c.w, height = c.h, x = c.left, y = c.top, t = c.t;
  F rad = T ? 47 : 52;
  F on = c.focus * (1. - c.send);
  F click = g((t - 43.24) / .127);
  F edge = 1. - c.send;
  d.save();
  castShadow(d, 51, .31, 0, 31);
  d.box(x + 1, y + 3, width - 2, height - 4, rad, 0x160c12);
  d.restore();
  d.box(x, y, width, height, rad, tint(0x211c20, 0x322129, c.send));
  d.save();
  d.roundPath(x, y, width, height, rad);
  d.mask();
  d.linear(x, y, x + width * .49, y + height,
           {{0, 0xb39396, .064}, {.68, 0x683134, .018}, {1, 0x271623, .036}});
  d.haze(x + c.inset + 167, y, 460, 197, blush, click * .153);
  d.restore();
  d.roundPath(x, y, width, height, rad);
  d.stroke(tint(0x826974, blush, on * .733), 2.4 + .6 * on, .88 * edge + .14 * c.send);
  if (click > .001) {
    d.save();
    d.alpha(click * .26);
    d.roundPath(x - 4, y - 4, width + 8, height + 8, rad + 4);
    d.stroke(blush, 6.4);
    d.restore();
  }
}
void actions(Draw &d, const Chat &c) {
  if (c.tools < .001)
    return;
  d.save();
  d.alpha(c.tools);
  F x = c.x + 17, b = c.b;
  d.line(x - 19, b, x + 19, b, muted, 4.5);
  d.line(x, b - 19, x, b + 19, muted, 4.5);
  d.line(x + 64, b - 17, x + 64, b + 17, muted, 1.94, .42);
  d.txt("Agent", x + 109, b, 43, muted, 1, 1, -.033, 0);
  F chevron = x + 109 + d.measure("Agent", 43, 1, -.033) + 34;
  d.begin(chevron - 11, b - 4);
  d.to(chevron, b + 7);
  d.to(chevron + 11, b - 4);
  d.stroke(muted, 3.52);
  F active = s(43.345, 43.551, c.t);
  d.move(c.left + c.w - (T ? 76 : 86), b);
  d.scale(1. - .144 * c.down);
  d.dot(0, 0, T ? 49 : 51, tint(tint(0x57494f, blush, active), porcelain, .89 * c.down));
  U fg = tint(muted, ink, active);
  d.line(0, 20, 0, -20, fg, 5.68);
  d.begin(-20, 0);
  d.to(0, -20);
  d.to(20, 0);
  d.stroke(fg, 5.68);
  d.restore();
}
void prompt(Draw &d, const Chat &c) {
  F t = c.t;
  F focus = c.focus;
  F valid = s(45.357, 45.527, t);
  if (t < 43.365)
    d.txt("Ask anything", c.x, c.base - .33 * c.fs, c.fs, muted, .57 * (1 - s(43.174, 43.35, t)), 1,
          -.042, 0);
  F advance = span(d, c.first.substr(0, c.count1), c.x, c.base, c.fs, porcelain, 1, 1, -.035);
  F y = c.base;
  F size = c.fs;
  if (c.count2 > 0 || t > 44.51) {
    y += c.advance;
    size = c.fsLink;
    advance = span(d, c.link.substr(0, c.count2), c.x, y, c.fsLink,
                   tint(porcelain, blush, .63 + .37 * valid), 1, 2, -.026);
    F underline = ride(45.389, 45.79, t);
    if (underline > .001)
      d.line(c.x, y + 13, c.x + advance * underline, y + 13, blush, 1.97, .71);
  }
  F caret = focus * (1. - s(45.807, 45.883, t)) * (1. - .88 * g((t - 45.663) / .063));
  if (caret > .002)
    d.box(c.x + advance + 4, y - size * .827, 4.65, size * 1.037, 2.3, blush, caret);
  if (t < 43.753) {
    F arrive = ride(42.917, 43.254, t);
    F exit = glide(43.236, 43.701, t);
    F h = g((t - 43.245) / .041);
    d.save();
    d.move(c.x + 166 + 255 * (1. - arrive) + 224 * exit,
           c.base - 8 + 84 * (1. - arrive) + 68 * exit);
    d.alpha((1. - exit) * s(42.998, 43.168, t));
    d.scale(1. - .097 * h);
    // The text cursor seen inside an editable region.
    for (int j = 0; j < 2; j++) {
      d.begin(-10, -26);
      d.to(0, -22);
      d.to(10, -26);
      d.begin(0, -22);
      d.to(0, 22);
      d.begin(-10, 26);
      d.to(0, 22);
      d.to(10, 26);
      d.stroke(j ? porcelain : night, j ? 3.4 : 6.87);
    }
    d.restore();
  }
}
void working(Draw &d, const Chat &c) {
  if (c.busy < .001)
    return;
  F x = W * .5 - (T ? 404 : 554), y = c.bottom + (T ? 139 : 120) + 42 * (1. - c.busy);
  d.save();
  d.move(x, y);
  d.alpha(c.busy);
  for (int j = 0; j < 11; j++) {
    F r = (c.t - 46.03) * 7.7 + j * tau / 11;
    F k = j / 10.;
    d.line(14 * cos(r), 14 * sin(r), 27 * cos(r), 27 * sin(r), blush, 5.61, .16 + .84 * k);
  }
  d.txt("Reading start.md", 60, 0, T ? 47 : 48, porcelain, 1, 1, -.038, 0);
  d.restore();
}
} // namespace start
void signature(Draw &d, F t, bool imprint = true) {
  start::lockup(d, t, imprint);
  if (t < 42.82)
    return;
  start::Chat chat(t);
  F title = s(42.937, 43.329, t);
  if (T) {
    d.txt("Ask your agent", d.x, chat.headline - 69, 115, porcelain, title, 1, -.061, .5, 929);
    d.txt("to get started.", d.x, chat.headline + 60, 115, porcelain, title, 1, -.061, .5, 929);
  } else
    d.txt("Ask your agent to get started.", d.x, chat.headline, 97, porcelain, title, 1, -.061, .5,
          1574);
  if (chat.alpha <= .001)
    return;
  d.save();
  d.alpha(chat.alpha);
  CGContextBeginTransparencyLayer(d.c, nullptr);
  start::focusRing(d, chat);
  start::actions(d, chat);
  start::prompt(d, chat);
  start::working(d, chat);
  CGContextEndTransparencyLayer(d.c);
  d.restore();
}
void package(Draw &d, F sec) {
  sheet(d);
  if (sec < 33.34)
    packRecord(d, sec);
  if (sec >= 32.5)
    signature(d, sec + 10.);
}
