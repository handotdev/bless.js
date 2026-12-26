#pragma once
namespace deck {
// A macro lens, focused on the diamond. Dimensions of the pickup are in mm.
struct Lens {
  F t, y, focus, eye, sx, sy, f, pitch, turn, lift, boom, sign;
  // One dolly, including the lead-in from the previous lap. The V on
  // the cartridge and the closing lockup share a single vector outline.
  Lens(F local) : t(local) {
    F travel = s(-.95, 1.27, t), pan = e(1.03, 2.46, t);
    F push = s(1.08, 2.48, t), drift = u(1.29, 6.85, t);
    const F introWidth = T ? 342. : 300.;
    F mm = mix(introWidth / 5.2, T ? 83. : 90., travel);
    mm = mix(mm, T ? 83. : 146., push) + drift * (T ? 4. : 6.);
    sign = mix(.298 * introWidth, mm * (T ? 1.64 : 1.68), s(-1.02, .19, t));
    eye = T ? 5.15 : 4.3;
    f = (T ? 2670 : 2470) + travel * 180 + push * 480;
    focus = f / mm;
    pitch = atan(eye / focus);
    turn = .205 * e(-1.14, -.005, t) - .342 * s(.01, 1.54, t) + .216 * pan - drift * .26;
    F dt = max(0., t - 1.);
    lift = 1.23 * (1 - e(.715, 1.005, t)) + 1.81 * (1 - e(-.46, .66, t));
    boom = lift + .19 * exp(-dt * 28) * sin(dt * 96) + .019 * s(.995, 1.08, t) * sin(180 * dt);
    sx = sy = 0;
    auto point = stamp();
    // At rest, registration is exact even with the perspective lens.
    sx = mix(W * .5 - introWidth * .545 - point.x, W * (T ? .40 : .45), travel);
    sy = mix(signatureY() - point.y, H * (Q ? .803 : T ? .601 : .737), travel);
    sx = mix(sx, W * (T ? .43 : .789), pan) + drift * (T ? 46 : 78);
    sy = mix(sy, H * (Q ? .833 : T ? .788 : .675), pan) - drift * (T ? 22 : 21);
    y = sy - f * eye / focus;
  }
  Pt stamp() const { return project(T ? .74 : .68, 6.18 + boom, -1.71); }
  Pt project(F a, F h, F b = 0) const {
    F z = b * cos(turn) + a * sin(turn), r = a * cos(turn) - b * sin(turn);
    F v = h - eye;
    F dep = (focus + z) * cos(pitch) - v * sin(pitch);
    return {sx + r * f / dep, sy - f * (v * cos(pitch) + (focus + z) * sin(pitch)) / dep};
  }
};
void facet(Draw &d, initializer_list<Pt> vs, U paint, F alpha = 1) {
  auto i = vs.begin();
  d.begin(i->x, i->y);
  for (++i; i != vs.end(); ++i)
    d.to(i->x, i->y);
  d.close();
  d.fill(paint, alpha);
}
void jewel(Draw &d, const Lens &l) {
  const F lift = l.lift;
  auto pos = [&](F a, F h, F b = 0.) { return l.project(a, h + lift, b); };
  Pt tip = pos(0, 0), edge = pos(-.285, .55), rhs = pos(.287, .56), p = pos(-.31, .84),
     q = pos(.30, .94), f = pos(-.067, .584);
  facet(d, {edge, tip, rhs, q, p}, 0xc59c82);
  facet(d, {edge, f, tip}, 0xf05239);
  facet(d, {f, rhs, tip}, 0xecc6a5);
  facet(d, {f, tip, pos(.058, .28)}, 0xfffbf2);
  facet(d, {f, edge, p}, 0xca6342);
  facet(d, {edge, p, pos(-.12, .84)}, 0xffc5a0);
  facet(d, {f, q, p}, 0x1e1820);
  facet(d, {f, q, rhs}, 0xfff6ed);
  d.line(edge.x, edge.y, tip.x, tip.y, 0xffddd9, 1.2);
  d.haze(edge.x, edge.y, 21, 19, 0xff6549, .63);
}
void link(Draw &d, Pt a, Pt b, F radius, U warm) {
  F dx = b.x - a.x, dy = b.y - a.y, w = hypot(dx, dy);
  d.save();
  d.move(a.x, a.y);
  d.turn(atan2(dy, dx));
  d.save();
  d.roundPath(-radius * .3, -radius, w + radius * .35, 2 * radius, radius * .65);
  d.mask();
  d.linear(0, -radius, 0, radius,
           {{0, 0xf9bb9b},
            {.059, 0xfff5da},
            {.15, 0x92705d},
            {.26, 0x43333b},
            {.37, 0x181419},
            {.63, 0x342631},
            {.69, 0xc0977b},
            {.727, 0xfde4d1},
            {.78, 0x755449},
            {.91, warm},
            {1, 0xe45b43}});
  for (int i = 0; i < 60; i++) {
    F z = radius * (rnd(i) - .5) * 1.89;
    d.line(.31 * radius, z, w * .975, z, i % 2 ? 0xffffff : 0, .5 + .8 * rnd(2 * i),
           .09 * rnd(i + 205));
  }
  d.linear(0, 0, w, 0,
           {{0, 0xff6637, .17}, {.38, 0xffce97, .12}, {.76, 0x1d0a16, .27}, {1, 0x040308, .8}});
  d.restore();
  d.restore();
}
void cartridge(Draw &d, const Lens &l) {
  auto p = [&](F a, F h, F b = .0) { return l.project(a, h + l.boom, b); };
  Pt needle = l.project(-.07, l.lift + .83), p1 = p(6.23, 3.10);
  jewel(d, l);
  link(d, needle, p1, l.f / l.focus * .30, 0x592825);
  link(d, p(4.99, 2.71), p(6.5, 3.25), l.f / l.focus * .66, 0x593335);
  link(d, p(5.65, 2.83), p(7, 3.33), l.f / l.focus * .82, 0x231728);
  d.haze(needle.x, needle.y, 31, 27, 0xffc276, .33);
  d.haze(needle.x, needle.y, 78, 48, 0xff5f38, .12);
  // Rubber damper, gold collar, ceramic cantilever housing.
  Pt q = p(5.54, 2.29), se = p(16, 2.82), nw = p(4.24, 5.02);
  facet(d, {q, se, p(16, 5.9), nw}, 0x271116);
  facet(d, {q, p(7.24, 2.57), p(6.56, 5.46), nw}, 0x65241e);
  for (int i = 0; i < 13; i++) {
    F x = i * .68 + 7.26;
    Pt a = p(x, 2.43 + .049 * (x - 7)), b = p(x - .5, 4.19 + .04 * (x - 7));
    d.line(a.x, a.y, b.x, b.y, 0x0d080a, l.f / l.focus * .39);
    d.line(a.x + 3, a.y, b.x + 3, b.y, 0xe18d67, 1, .52);
  }
  d.line(nw.x, nw.y, q.x, q.y, 0xff8159, 2.2);
  d.line(q.x, q.y, se.x, se.y, 0xe24136, 1.46);
  // Deep ruby enamel body with a stepped lower lip.
  auto A = p(-3.16, 5.68, -1.7), B = p(-1.27, 4.14, -1.7), C = p(20, 4.3, -1.7),
       D = p(20, 13, -1.7), E = p(-3.48, 13, -1.7);
  auto F0 = p(-3.16, 5.68, 2.4), F1 = p(-1.27, 4.14, 2.4);
  facet(d, {F0, F1, p(20, 4.3, 2.4), C, B, A}, 0x671422);
  facet(d, {F0, A, B, F1}, 0xb6442f);
  Pt edge = p(-3.48, 13, 2.4);
  facet(d, {edge, E, A, F0}, 0x8a1825);
  d.line(A.x, A.y, F0.x, F0.y, 0xffb48a, 3.1, .65);
  d.save();
  d.begin(A.x, A.y);
  for (auto pt : {B, C, D, E})
    d.to(pt.x, pt.y);
  d.close();
  d.mask();
  d.linear(A.x, A.y, C.x, C.y,
           {{0, 0xff6a4c},
            {.035, 0xe3322d},
            {.28, 0x941023},
            {.52, 0x5b0c1d},
            {.79, 0x300d14},
            {1, 0x19080f}});
  d.haze(A.x, A.y, 430, 350, 0xff3919, .65);
  d.line(A.x, A.y, B.x, B.y, 0xffbd86, 10, .9);
  d.line(C.x, C.y, B.x, B.y, 0xffb98e, 7, .65);
  d.line(E.x, E.y, A.x, A.y, 0xffd39e, 8, .85);
  for (int j = 0; j < 90; j++) {
    F y = 4.48 + .041 * j;
    Pt l0 = p(-3.6, y, -1.7), l1 = p(20, y, -1.7);
    d.line(l0.x, l0.y, l1.x, l1.y, j % 2 ? 0xffbfb2 : 0x160b0d, .61, .028 * rnd(j + 216));
  }
  d.line(B.x, B.y + 10, C.x, C.y + 10, 0x780c21, 4, .48);
  d.restore();
  auto s1 = p(-3.55, 8.53, -2.45), s2 = p(21, 8.8, -2.45), s3 = p(21, 14, -2.45),
       s4 = p(-3.55, 14, -2.45);
  d.save();
  d.begin(s1.x, s1.y);
  for (auto pt : {s2, s3, s4})
    d.to(pt.x, pt.y);
  d.close();
  d.mask();
  d.linear(s1.x, s1.y, s1.x, s4.y,
           {{0, 0x181218},
            {.028, 0x372429},
            {.053, 0x160f13},
            {.09, 0x24171d},
            {.4, 0x100b11},
            {1, 0x100a12}});
  d.haze(s1.x + 125, s1.y, 315, 210, 0xf98a44, .18);
  for (int i = 0; i < 7; i++) {
    F dy = (.48 + .19 * i) * l.f / l.focus;
    d.line(s1.x, s1.y - dy, s2.x, s2.y - dy, 0x030307, 4, .50);
    d.line(s1.x, s1.y - dy - 3, s2.x, s2.y - dy - 3, 0xecaf86, .8, .19);
  }
  d.restore();
  d.line(s1.x, s1.y, s2.x, s2.y, 0xffb17a, 4, .64);
  d.line(s1.x, s1.y - 4, s2.x, s2.y - 4, 0x23121a, 5);
}

} // namespace deck
#include "engraving.hpp"
namespace deck {
void macroShot(Draw &d, const Lens &l) {
  F t = l.t + 5.;
  Pixels cart;
  CGImageRef im;
  {
    Draw c(cart, t);
    fill(cart.begin(), cart.end(), 0);
    cartridge(c, l);
    engrave(cart, l);
    im = CGBitmapContextCreateImage(c.c);
  }
  d.base(0x100a12);
  // Narrow plane of focus. Soft room lights and the vertical reflections they cast.
  F x0 = W * .215 + 81 * (t - 5.5) + (T ? -175 : 403) * s(1., 2.6, l.t);
  d.haze(x0, l.y - 14, 790, 340, 0xe52c1c, .47);
  d.haze(x0 - 130, l.y + 85, 574, 249, 0xff933e, .44);
  for (int k = 0; k < 10; k++) {
    F x = x0 - 408 + 881 * rnd(k * 283 + 1);
    F y = l.y - 11 - 139 * rnd(k + 29);
    F r = 21 + 69 * rnd(k + 561);
    d.haze(x, y, r, r, 0xfcb361, .59);
    d.dot(x, y, r * .65, 0xff743b, .12);
  }
  Pixels &a = cart;
  auto dest = (U *)CGBitmapContextGetData(d.c);
  const F touch = g((t - 6.02) / .078);
  const F release = max(0., (t - 5.998));
  // The strip light catches each rotation of the platter.
  const F sweep = .5 + .5 * sin(2 * PI * l.t / 1.8);
  F lightPan = s(1.2, 2.52, l.t);
  // Intersect each row of the lens with a polished black vinyl plane.
  for (int j = max(0, int(l.y)); j < H; j++) {
    float m = (j - l.sy) / l.f;
    float dz = l.eye / (m * cos(l.pitch) + sin(l.pitch));
    float z = dz * (cos(l.pitch) - m * sin(l.pitch)) - l.focus;
    if (z > 270 || dz <= 0)
      continue;
    float pix = dz / l.f, y = j - l.sy;
    float sharp = g(z / 5.1), near = g(z / 14);
    float mv = 3.5 * (t - 4.7);
    float u0 = sin(l.turn + .12), v0 = cos(l.turn + .12);
    float hot = g((z + .7) / 6.2);
    for (int i = 0; i < W; i++) {
      F xx = i - l.sx;
      float x = xx * pix;
      float u = x * v0 + z * u0 + 105, v = z * v0 - x * u0;
      float r = sqrtf(u * u + v * v);
      float k = (r - 105) * tau / .211 + .7 * sin(.24 * z + .3 * x) - mv;
      float line = .5 + .49 * cosf(k);
      float center = expf(-.5f * sq((x + z * .45f + 1.9f) / 3.27f));
      float pool = expf(-.4f * sq((x + z * .46f + 1.76) / 5.58));
      float slide = .6 + .4 * cos(k * .096f + 1.7);
      float light = (1 + sharp * (line - .45f) * 1.47f);
      float rim = g((x - 12 + .18 * z) / 3.3f);
      float strength =
          (.19 + .59 * near + .24 * sharp) * light * (1.19 + .12 * sweep - lightPan * .19);
      float white = (rim * 85 + 22 * pool + 86 * center * slide) * strength;
      float red = (44 * pool + 118 * center * slide) * strength + 20 * hot;
      float pop = (.62 * g((r - 105 + release * 13) / .093) +
                   .3 * g((r - 105 + release * 13 - .28) / .072)) *
                  s(0, .023, release) * (1 - s(.19, .48, release));
      float broad = pop * near;
      float dust = rnd((int)(r * 139.2) * 641 + (int)(v * 13. - t * 870));
      float glint = (dust > .9985 ? dust * 180 : 0) * sharp;
      float grain = 3.5 * sharp * (.5 - rnd(i + 4821 * j));
      float white0 = white + glint + grain;
      F cr = 18 + white0 + red + 180 * broad, cg = 9 + white0 * .77 + red * .077 + 59 * broad,
        cb = 16 + white0 * .78 + red * .093 + 46 * broad;
      // The inverted, occluded reflection closes the gap as the needle lands.
      if (y > 0) {
        int j2 = int(2 * l.sy - j + (.52 + .009 * y) * sin(k + z * 1.62));
        int i2 = int(i + (.5 + .002 * y) * cos(k - 1.34));
        if (j2 >= 0 && j2 < H && i2 >= 0 && i2 < W) {
          U c = a[j2 * W + i2];
          if (c >> 24) {
            float f = (.021 + .53 * g(y / 184)) * (1 - .31 * line * sharp) * s(685, 210, y);
            float attenuation = 1.f - f * ((c >> 24) / 255.f);
            cr = cr * attenuation + ((c >> 16) & 255) * 1.16 * f;
            cg = cg * attenuation + ((c >> 8) & 255) * f;
            cb = cb * attenuation + (c & 255) * f;
          }
        }
      }
      float alpha = s(266, 57, z);
      U bg = dest[i + j * W];
      dest[i + j * W] = 0xff000000 | tint(bg, rgb(cr, cg, cb), alpha);
    }
  }
  d.photo(im, 0, 0, W, H);
  CGImageRelease(im);
  d.haze(l.sx, l.sy, 370, 175, 0xff4625, .33 * touch);
  d.haze(l.sx, l.sy, 138, 44, 0xff963a, .7 * touch);
  d.haze(l.sx, l.sy, 57, 19, 0xffedc8, .93 * touch);
  d.haze(l.sx, l.sy, 394, 2.9, 0xfdd796, .8 * touch);
}
} // namespace deck
