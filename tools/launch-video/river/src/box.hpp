#pragma once
using V3 = float __attribute__((ext_vector_type(3)));
float dot3(V3 a, V3 b) {
  V3 c = a * b;
  return c.x + c.y + c.z;
}
V3 norm(V3 a) { return a * (1.f / sqrtf(dot3(a, a) + 1e-10f)); }
V3 ref3(V3 a, V3 n) { return a - 2 * dot3(a, n) * n; }
float high(V3 a) { return max(a.x, max(a.y, a.z)); }
V3 mag3(V3 a) { return {abs(a.x), abs(a.y), abs(a.z)}; }
V3 pos(V3 a) { return {max(a.x, 0.f), max(a.y, 0.f), max(a.z, 0.f)}; }
struct Rot {
  float s, c;
  Rot(float a) : s(sinf(a)), c(cosf(a)) {}
  void turn(float &x, float &y) {
    float p = c * x - s * y;
    y = s * x + c * y;
    x = p;
  }
  V3 spin(V3 a, int axis) {
    float x = a.x, y = a.y, z = a.z;
    if (axis == 1)
      turn(x, z);
    else if (axis == 2)
      turn(x, y);
    else
      turn(y, z);
    return {x, y, z};
  }
};
struct Box {
  Rot rx, ry, rz;
  vector<U> logoPixels;
  float sweep;
  Box(F t)
      : rx(-.226 - .48 * (1 - e(19.45, 21.68, t)) + .045 * sin(t * 2.2)),
        ry(.39 + 4.83 * (1 - e(19.4, 21.68, t)) - .12 * (t - 21.78)),
        rz(.052 * cos(t * 4) - .65 * (1 - e(19.4, 21.64, t))) {
    sweep = 3.2 * (t - 21.63);
    Draw m(logoPixels, t, 640, 640);
    m.mark(320, 320, 581, ice);
  }
  V3 local(V3 a) { return ry.spin(rx.spin(rz.spin(a, 2), 0), 1); }
  V3 global(V3 a) {
    Rot a1 = ry, b = rx, c = rz;
    a1.s *= -1;
    b.s *= -1;
    c.s *= -1;
    return c.spin(b.spin(a1.spin(a, 1), 0), 2);
  }
  float stamp(float u, float v) {
    float a = 320 + u * 512, b = 320 + v * 512;
    if (a < 0 || b < 0 || a >= 639 || b >= 639)
      return 0;
    int i = a, j = b;
    float x = a - i, y = b - j;
    auto *p = logoPixels.data() + 640 * j + i;
    return ((1 - y) * ((p[0] & 255) * (1 - x) + (p[1] & 255) * x) +
            y * ((p[640] & 255) * (1 - x) + (p[641] & 255) * x)) *
           .003921569f;
  }
  static float lobe(float x) {
    x = 1 + x * x * .28f;
    x *= x;
    return 1 / (x * x);
  }
  V3 paint(V3 a, V3 r) {
    V3 q = mag3(a), A = pos(q - .88f);
    V3 N = norm(A * V3{a.x < 0 ? -1.f : 1.f, a.y < 0 ? -1.f : 1.f, a.z < 0 ? -1.f : 1.f});
    V3 R = global(ref3(r, N)), n = global(N);
    float ix = a.x, iy = a.y;
    if (q.x >= max(q.y, q.z)) {
      ix = a.z;
      iy = a.y;
    }
    if (q.y >= max(q.x, q.z)) {
      ix = a.x;
      iy = a.z;
    }
    V3 azi = global(a);
    float v = R.y - .28f * R.x;
    float hot = lobe((v + .46f) * 4.2f) * .84f + lobe((v - .63f) * 5) * .63f +
                lobe((R.x + .83f) * 8) * .73f;
    float s1 = lobe((v + .62f) * 25) + lobe((R.x - .65f) * 21) +
               .72f * lobe((R.x + .64f + R.z * .2f) * 28) + .85f * lobe((v - .18f) * 28);
    float face = abs(dot3(N, r)), rim = 1 - face;
    float w = max(abs(ix), abs(iy));
    float sweepA = lobe((azi.x - .32f * azi.y - sweep) * 4);
    float inner = .27f * lobe((w - .818f) * 208) + .25f * lobe((w - .79f) * 189) +
                  .33f * lobe((w - .874f) * 136);
    float rimlit =
        (lobe((w - .881f) * 100) + lobe((w - .935f) * 200) + .47f * lobe((w - .966f) * 175)) * .82f;
    float wire = lobe((iy - .731f) * 152) * lobe(ix * 1.6f);
    float shadow = clamp(.92f + .25f * n.y - .77f * n.x, .07f, 1.f);
    float refr = lobe((abs(ix) + .21f * iy - .665f) * 4.1f) * .49f +
                 .92f * lobe((iy - .59f - .22f * ix) * 3.4f);
    float tex = lobe((w - .722f) * 54) * (.42f + .37f * cosf(169 * (ix + iy)));
    V3 c = {80, 2, 23};
    c += V3{117, 12, 14} * (refr + .53f * hot + .19f * tex);
    c += V3{92, 28, 9} * (.23f + .59f * azi.y + .26f * azi.x + .26f * rim + .7f * sweepA);
    c *= shadow;
    c += V3{114, 26, 20} * (hot + .32f * s1 + .35f * tex + .9f * inner + .53f * rimlit);
    c += V3{228, 148, 116} *
         ((.11f + 1.68f * rim) * s1 + .19f * inner + .51f * rimlit + .41f * rim * hot);
    c += V3{117, 85, 54} * (rim * rim * 1.61f + .26f * sweepA);
    if (a.z < -.91) {
      float u = a.x, v = a.y;
      float p = stamp(u, v), b = stamp(u + .027, v - .037), edge = stamp(u - .012, v + .019);
      float halo = lobe((.22f - u) * 3.2f) * lobe((.28f - v) * 3.8f);
      if (b > p)
        c += V3{36, 1, 22} * (b - p);
      c += V3{109, 43, 11} * (.28f * halo + .46f * wire);
      c = c * (1 - p) + V3{255, 192, 148} * p + V3{10, 51, 79} * p * (.62f - v + .24f * u + sweepA);
      c += V3{96, 78, 43} * max(0.f, edge - p);
    }
    return c;
  }
  void render(Draw &d, F px, F py, F size) {
    if (size < 10)
      return;
    int w = ceil(size * 1.9);
    w = min(w, 1440);
    vector<U> pixels(w * w);
    V3 origin = local({0, 0, -5});
    for (int j = 0; j < w; j++)
      for (int i = 0; i < w; i++) {
        float x = (i + .5f) / w - .5f, y = (j + .5f) / w - .5f;
        V3 r = norm(local({3.8f * x, 3.8f * y, 5}));
        V3 inv = {1.f / (r.x + 1e-8f), 1.f / (r.y + 1e-8f), 1.f / (r.z + 1e-8f)};
        V3 t0 = (-origin) * inv, ds = mag3(inv);
        float near = high(t0 - ds), far = -high(-t0 - ds);
        if (near >= far)
          continue;
        V3 a = origin + near * r;
        for (int iter = 0; iter < 44; iter++) {
          V3 A = pos(mag3(a) - .88f);
          float dist = sqrt(dot3(A, A)) - .12f;
          if (dist < .0001f || dist > .2f)
            break;
          a += r * dist;
        }
        V3 A = pos(mag3(a) - .88f);
        float mult = clamp((.1217f - sqrt(dot3(A, A))) * 589, 0.f, 1.f);
        if (mult < .002f)
          continue;
        V3 col = paint(a, r);
        col = V3{min(255.f, col.r), min(255.f, col.g), min(255.f, col.b)} * mult;
        pixels[j * w + i] = U(mult * 255) << 24 | rgb(col.r, col.g, col.b);
      }
    auto p = CGDataProviderCreateWithData(0, pixels.data(), pixels.size() * 4, 0);
    auto im = CGImageCreate(w, w, 8, 32, w * 4, space, pixelFormat, p, 0, true,
                            kCGRenderingIntentDefault);
    d.photo(im, px - size * .95, py - size * .95, size * 1.9, size * 1.9);
    CGImageRelease(im);
    CGDataProviderRelease(p);
  }
};
void fileChip(Draw &d, F x, F y, F ang, F scale, F rot, int i, F opacity) {
  static const string files[] = {"page.tsx",  "app.css",    "routes",   "server",   "logo.svg",
                                 "assets",    "layout.tsx", "data.ts",  "V8",       "fonts",
                                 "Blood",     "styles.css", "icon.svg", "index.ts", "runtime",
                                 "cover.jpg", "app.tsx"};
  d.save();
  d.move(x, y);
  d.turn(ang);
  d.scale(scale * rot, scale);
  bool bright = i % 9 == 0 || i % 11 == 0;
  U fg = bright ? 0x62192a : 0xffb098;
  d.alpha(opacity);
  d.begin(-78, -92);
  d.to(30, -92);
  d.to(78, -44);
  d.to(78, 92);
  d.to(-78, 92);
  d.close();
  d.save();
  d.mask();
  if (bright)
    d.linear(0, -96, 30, 80, {{0, cream}, {1, 0xffa996}});
  else
    d.linear(14, -92, -7, 96, {{0, i % 3 == 0 ? 0xea2c45u : 0x7f102cu}, {1, 0x320819}});
  d.restore();
  d.begin(-78, -92);
  d.to(30, -92);
  d.to(78, -44);
  d.to(78, 92);
  d.to(-78, 92);
  d.close();
  d.stroke(bright ? 0xffdad2 : 0xff855c, 2, .87);
  d.begin(30, -92);
  d.to(30, -44);
  d.to(78, -44);
  d.fill(bright ? 0xff9080 : 0xff8564, .86);
  if (scale > .21) {
    if (i % 3 == 0)
      d.mark(-34, -46, 43, fg);
    else
      d.mono(i % 3 == 1 ? "{ }" : "</>", -57, -48, 32, fg, 1, 0);
    d.mono(files[i % 17], -56, 4, 24, bright ? ink : cream, 1, 0, 115);
    for (int j = 0; j < 3; j++)
      d.rect(-55, 34 + 12 * j, 32 + 82 * rnd(i * 11 + j), 3, fg, .63);
  }
  d.restore();
}
void binary(Draw &d) {
  F t = d.t, y = d.y, x = d.x, lock = e(19.96, 21.51, t), exit = e(22.61, 23.12, t);
  F center = y - (T ? 171 : 112) * lock + 18 * cos(t * 3.28);
  F open = out(18.85, 20.17, t);
  d.base(0x11060f);
  d.haze(x, center, W * .784, H * .787, 0x991025, .47 + .33 * lock);
  d.haze(x, center, 648, 548, 0xff2b25, .96);
  d.haze(x, center, 417, 320, 0xffc469, g((t - 20.62) / .51));
  dust(d, t, .95, 211, -41, 9);
  F coil = 1 - s(20.75, 21.74, t);
  if (coil > .001) {
    d.save();
    d.blend();
    d.move(x, center);
    for (int i = 0; i < 161; i++) {
      F a0 = i * 2.4 + 1.36 * t + .121 * sin(i) + .59 * sin(i * .08);
      F start = fr(.612 * rnd(i + 3) - t * .82 + i * .051);
      F len = rnd(i + 666) * .58 + .17;
      for (int k = 0; k <= 42; k++) {
        F u = (k / 42.) * len + start;
        F a = a0 + 2.68 * u, rad = (T ? 572 : 721) * pow(u, 1.35);
        F X = rad * cos(a) * (T ? 1 : 1.38), Y = rad * sin(a) * (T ? 1.38 : .93);
        if (!k)
          d.begin(X, Y);
        else
          d.to(X, Y);
      }
      d.stroke(i % 9 == 0 ? 0xffbd78 : 0xe31826, .86 + 2.22 * rnd(i * 3),
               (.1 + .36 * rnd(i + 31)) * coil * open * s(0, .13, start) * s(1, .87, start));
    }
    d.restore();
  }
  if (t < 21.63) {
    struct Flyer {
      F x, y, size, a, spin, op;
      int i;
    };
    vector<Flyer> cards;
    for (int i = 0; i < 285; i++) {
      F draw = rnd(i * 13 + 7);
      F arrival = 19.67 + draw * 1.84;
      F age = (arrival - t) / 1.59;
      if (age < 0 || age > 1.46)
        continue;
      F p = age * (.68 + .46 * rnd(i + 7));
      F z = pow(p, 1.44);
      F a = i * 2.39996 + 2.32 * p + t * 1.36;
      F rx = (T ? 864 : 1312) * z, ry = (T ? 1204 : 912) * z;
      F X = x + cos(a) * rx, Y = center + sin(a) * ry;
      F sz = (.14 + .89 * sq(rnd(i * 9 + 126))) * pow(z, .88);
      if (X < -sz * 150 || X > W + sz * 150 || Y < -sz * 150 || Y > H + sz * 150 || sz < .029)
        continue;
      F op = s(0, .245, p) * s(1.46, 1.21, age);
      F ang = .63 * sin(i * 5.64 + t * 2) + .83 * age * (rnd(i + 99) - .5);
      cards.push_back({X, Y, sz, ang, .61 + .39 * cos(i + 2 * t), op, i});
    }
    sort(cards.begin(), cards.end(), [](auto a, auto b) { return a.size < b.size; });
    for (auto f : cards)
      fileChip(d, f.x, f.y, f.a, f.size, f.spin, f.i, f.op);
  }
  F size = (T ? 492 : 368) * (1 + .34 * (1 - lock)) * out(19.42, 21.56, t) *
           (.84 + .16 * lock + .04 * g((t - 21.54) / .078));
  F flash = g((t - 21.51) / .157);
  d.haze(x, center + size * .54, 1.14 * size, size * .192, 0xfc243c, .28 * lock);
  if (size > 0)
    Box(t).render(d, x, center, size * (1 + 3.26 * exit));
  glint(d, x + size * (.21 + .16 * sin(t * 3)), center - size * .51, 315, flash);
  d.flare(x, center + size * .62, 918, .66 * flash);
  F v = out(20.79, 21.64, t);
  F duration = s(20.82, 21.25, t) * (1 - s(22.57, 22.94, t));
  F label = center + (T ? 462 : 375) + (1 - v) * 198 + 734 * exit;
  d.lit("One executable.", x, label, T ? 130 : 139, T ? 915 : 1640, duration, 0xffaea0);
  d.txt("App and runtime in a single binary.", x, label + (T ? 118 : 132), T ? 49 : 56, 0xffcdbe,
        s(21.28, 21.74, t) * (1 - exit), 1, -.046, .5, W * .853);
}
