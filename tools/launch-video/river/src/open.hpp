#pragma once
// Precompute rounded type relief at high resolution. Track two moving strip lights
// in the local surface normal to get layered reflections in the glass.
struct Relief {
  struct Material {
    float nx, ny, z, rough, coverage;
  };
  vector<Material> mat;
  int w, h;
  Relief(string text, int width) {
    auto &l = letters(text, 0, -.068);
    w = width;
    h = round((w - 16) * l.bounds.size.height / l.bounds.size.width) + 16;
    vector<U> a(w * h);
    {
      Draw b(a, 0, w, h);
      b.fit(l.path, w * .5, h * .5, w - 16);
      b.fill(ice);
    }
    vector<float> dist(w * h);
    mat.resize(w * h);
    for (int k = 0; k < w * h; k++)
      dist[k] = (a[k] & 255) < 128 ? 0.f : 1e5f;
    for (int di : {1, -1})
      for (int j = 1; j < h - 1; j++)
        for (int i = 1; i < w - 1; i++) {
          int n = di > 0 ? j * w + i : w * h - 1 - (j * w + i);
          float *v = &dist[n];
          *v = min({v[0], 1 + v[-di * w], 1 + v[-di], 1.4142f + v[-di * w + 1],
                    1.4142f + v[-di * w - 1]});
        }
    vector<float> tmp(w * h);
    for (int it : {3, 6, 10, 10, 12})
      for (int ax = 0; ax < 2; ax++) {
        int L = ax ? h : w, l = ax ? w : h, st = ax ? w : 1;
        for (int i = 0; i < l; i++) {
          int k = ax ? i : i * w;
          float sum = 0;
          for (int j = -it; j < L; j++) {
            if (j + it < L)
              sum += dist[k + (j + it) * st];
            if (j > it)
              sum -= dist[k + (j - it - 1) * st];
            if (j >= 0)
              tmp[k + j * st] = sum / (2 * it + 1);
          }
        }
        swap(dist, tmp);
      }
    for (int k = 0; k < w * h; k++)
      if (a[k]) {
        float nx = (dist[k + 1] - dist[k - 1]) * .5f, ny = (dist[k + w] - dist[k - w]) * .5f,
              z = dist[k];
        mat[k] = {nx, ny, z,
                  float(sin(.019 * k / w + sin(k % w * .005) * 3) +
                        .55 * cos(k % w * .013 - k / w * .011)),
                  (a[k] >> 24) / 255.f};
      }
  }
  void draw(Draw &d, F a, F b, F width, F t) {
    vector<U> px(w * h);
    for (int j = 0; j < h; j++)
      for (int i = 0; i < w; i++) {
        int k = i + j * w;
        auto m = mat[k];
        if (m.coverage < .001f)
          continue;
        float X = float(i) / w, Y = float(j) / h;
        float spec = m.ny + .28f * m.nx + .12f * m.rough + .57f * (Y - .5f) +
                     .15f * sinf(7.6f * X - 2.6f * t);
        float sweep = X - .17f * Y + .036f * m.nx + .02f * m.rough - (-.12f + .81f * (t - 5));
        float hot = expf(-sq(sweep * 11)), shine = expf(-sq(sweep * 96));
        float bands = expf(-sq((spec - .46) * 8)) + .7 * expf(-sq((spec + .84) * 20)) +
                      .15 * expf(-sq((spec + .60) * 10));
        float inner = expf(-sq((m.z - 9.f) * .53f));
        float main = clamp(
            .53f + .33f * spec + .21f * m.rough + .08f * sinf(m.z * .15f) + .28f * hot, .0f, 1.f);
        float li = .98f * bands + .72f * inner + hot * .38f + shine * .18f;
        float co = m.coverage;
        auto red = (36 + 206 * main + 115 * li), green = (1 + 32 * main + 128 * li),
             blue = (22 + 31 * main + 92 * li);
        px[k] = U(255 * co) << 24 |
                rgb(min(255.f, red) * co, min(255.f, green) * co, min(255.f, blue) * co);
      }
    auto p = CGDataProviderCreateWithData(NULL, px.data(), px.size() * 4, NULL);
    auto im = CGImageCreate(w, h, 8, 32, w * 4, space, pixelFormat, p, NULL, true,
                            kCGRenderingIntentDefault);
    F height = width * h / w;
    d.photo(im, a - width / 2, b - height / 2, width, height);
    CGImageRelease(im);
    CGDataProviderRelease(p);
  }
};
Relief *blood;
void dust(Draw &d, F t, F amount = 1, F vx = 20, F vy = -60, int seed = 1) {
  for (int i = 1; i < 295; i++) {
    int k = seed * 1993 + 7 * i;
    F z = rnd(k + 1), x = fr(rnd(k) + (t - 3) * vx * (.3 + z) / W) * W,
      y = fr(rnd(k + 2) + (t - 3) * vy * (.3 + z) / H) * H;
    F a = amount * (.11 + .49 * sq(rnd(k + 4))) * (.6 + .4 * cos(t * 2 + i));
    if (i % 17 == 0)
      d.haze(x, y, 18, 18, 0xf75135, a * .64);
    d.line(x, y, x + vx * .009 * z, y + vy * .009 * z, i % 4 == 0 ? cream : 0xff8670,
           z * z * 2 + .58, a);
  }
}
void breeze(Draw &d, F tm, F y, F direction, F amp, F strength = 1, int count = 120, F tilt = 0) {
  d.save();
  d.blend();
  F w = W;
  for (int i = 0; i < count; i++) {
    F seed = i * 25 + 4, j = rnd(seed) - .5, v = rnd(seed + 1) - .5, a = rnd(seed + 2);
    F t = tm * direction;
    F start = fr(rnd(seed + 3) + t * (.13 + .82 * sq(a))) * 2.25 - 1.18;
    F end = min(start + .13 + .85 * rnd(seed + 7), 1.08);
    if (i < 26) {
      start = -.08;
      end = 1.08;
    }
    if (end < -.08 || start > 1.05)
      continue;
    F l = max(-.08, start);
    for (int k = 0; k <= 54; k++) {
      F q = mix(l, end, k / 54.), x = q * w;
      F A = sin(q * 4.92 - 1.8 * t + j * .61), B = sin(q * 7 + 1.5 * t + .84 * v + 1.1);
      F p =
          y +
          amp * (.45 * A + .18 * B + j * (.87 + .57 * B) + .13 * v + .08 * sin(q * 8 + j + 2 * t)) +
          tilt * w * (q - .5);
      if (k)
        d.to(x, p);
      else
        d.begin(x, p);
    }
    F wide = .5 + 2.2 * sq(a);
    d.stroke(i % 7 == 0   ? 0xffb88a
             : i % 3 == 0 ? 0xf52623
                          : 0xba0431,
             i < 19 ? 13 + i : wide,
             strength * (i < 19       ? .078
                         : i % 7 == 0 ? .28
                                      : .30));
  }
  d.restore();
}
void glint(Draw &d, F a, F b, F r, F op) {
  d.flare(a, b, r, op);
  d.save();
  d.blend();
  d.move(a, b);
  d.turn(-.98);
  d.haze(0, 0, r * .62, 1.9, 0xffd7a4, op);
  d.restore();
}
void speed(Draw &d) {
  F t = d.t, x = d.x, y = d.y;
  d.base(0x14060f);
  d.haze(x, hypot(x, y) * .5, 1760, 1550, 0x540822, .58);
  F cut = e(4.60, 5.17, t);
  F at = y + mix(T ? 425 : 356, 0, cut);
  d.haze(x, at, W * .81, 580, 0xd20f2d, .63);
  d.haze(W * .9, H * .11, W * .72, H * .27, 0x991028, .45);
  breeze(d, t, at, 1, T ? 470 : 330, .93, 170, -.18);
  breeze(d, t - .34, y - (T ? 508 : 384) + cut * 410, -1, 265, .52, 104, -.18);
  d.haze(x, y, 980, T ? 605 : 436, 0x200714, .74);
  dust(d, t, .86, 830, -162);
  F start = out(3.16, 3.85, t), whip = e(4.64, 5.03, t);
  d.save();
  d.pivot(x, y, (1.10 - .088 * start - .04 * (t - 3.83)) * (1 + .76 * whip), -.028 * (1 - start));
  F size = T ? 158 : 179;
  if (T) {
    for (int i = 0; i < 3; i++) {
      F v = out(3.17 + i * .057, 3.75 + i * .057, t);
      d.lit(vector<string>{"The fastest", "React", "framework"}[i], x + (1 - v) * 450 - whip * 860,
            y + (i - 1) * 160 + (1 - v) * 58, size, 903,
            s(3.14 + i * .058, 3.46 + i * .058, t) * (1 - s(4.69, 4.94, t)),
            i == 1 ? 0xff9488 : 0xffc3ad);
    }
  } else {
    for (int i = 0; i < 2; i++) {
      F v = out(3.16 + i * .072, 3.83 + i * .072, t);
      d.lit(i ? "React framework" : "The fastest", x + (1 - v) * 620 - whip * 1600,
            y + (i - .5) * 181 + (1 - v) * 36, size, 1620,
            s(3.15 + i * .073, 3.48 + i * .073, t) * (1 - s(4.69, 4.94, t)));
    }
  }
  d.restore();
  F light = u(3.18, 3.98, t);
  glint(d, mix(-.18, 1.28, light) * W, y + (T ? 240 : 170), 244, g((light - .63) * 3.6));
  if (t < 3.38) {
    F fly = e(3.0, 3.43, t), z = exp(4.13 * fly);
    F ax = x - (T ? 41 : 34), ay = y - (T ? 53 : 41);
    d.save();
    d.pivot(ax, ay, z, fly * .13);
    d.photo(joinFrame, 0, 0, W, H, 1 - s(3.12, 3.37, t));
    d.restore();
    d.haze(ax, ay, 1950, 1590, 0xffcc96, .84 * g((t - 3.205) / .063));
  }
}
void glass(Draw &d) {
  F x = d.x, y = d.y, t = d.t, k = e(4.82, 5.27, t);
  d.base(0x12060e);
  d.haze(x, y + 150, 1260, 785, 0x6c0621, .94);
  d.haze(x, y - 35, 827, 503, 0xb31027, .51);
  F drawin = out(4.915, 5.64, t), leave = e(6.63, 7.075, t);
  d.haze(x, H, 1370, 401, 0xab161c, .26);
  breeze(d, t, y + 63, 1, T ? 355 : 306, .39, 118, -.24);
  dust(d, t, 1, 42, -71, 4);
  F width = (T ? 928 : 1290) * (1 + .38 * (1 - drawin) + .036 * (t - 5.9) + leave * .64);
  F capY = y - (T ? 230 : 234);
  d.save();
  d.move(0, -leave * 325);
  d.txt("Native server written in", x, capY + (1 - drawin) * 88, T ? 57 : 64, cream,
        s(4.97, 5.36, t) * (1 - s(6.55, 6.96, t)), 1, -.043, .5, W * .85);
  d.restore();
  F offset = (1 - drawin) * W * .98 - leave * W * .86;
  d.save();
  d.move(offset, 0);
  F a = y + (T ? 36 : 63);
  d.haze(x, a, width * .61, width * .18, 0xff122a, .42);
  blood->draw(d, x, a, width, t);
  F p = u(5.02, 6.74, t);
  glint(d, x + width * (p - .49), a + width * (.115 * sin(11 * p + 2)), 224,
        .75 * g((p - .6) * 6) + .53 * g((p - .18) * 15));
  d.restore();
  if (t > 6.6)
    breeze(d, t, y + 143, 1, 210, s(6.6, 6.94, t), 130, -.22);
}
