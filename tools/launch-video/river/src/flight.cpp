#include "terrain.hpp"
#include "frames.hpp"
struct Cam {
  int W, H;
  bool tall;
  float t, zoom, flight, brake, lift;
  float Z, X, Y, f, sunR, bank, xSun, ySun, logo, wide, show, sunY, lx, ly, sx, sy, focus;
  static float bend(float z) {
    return 6.7f * sinf(.085f * z - .99f) + 1.37f * sinf(.168f * z - .47f) +
           .62f * sinf(z * .29f + .5f);
  }
  static float breadth(float z) { return 4.35f + .32f * cosf(z * .135f) + .24f * cosf(z * .324f); }
  Cam(int w, int h, float sec) : W(w), H(h), tall(w < h), t(sec) {
    const float ratio = tall ? .68f : 1.f;
    lift = ease(.66f, 1.53f, t);
    brake = smooth(.87f, 1.48f, t);
    float q = clamp(t - .87f, 0.f, .61f) / .61f;
    float time = min(.87f, t) + .61f * (q - q * q * q + .5f * q * q * q * q) +
                 .47f * max(0.f, t - 1.08f) / 44.f;
    Z = 3.8f + 26.f * time + 9.22f * time * time;
    X = bend(Z) + .67f * cosf(5.3f * t - .6f) * (1 - lift);
    Y = mix(tall ? 4.82f : 4.05f, 10.25f, lift) - .63f * sinf(2.9f * t) * (1 - lift);
    f = mix(tall ? 1030.f : 1200.f, 1105.f, lift);
    flight = ease(.73f, 1.74f, t);
    wide = ease(1.83f, 2.43f, t);
    logo = expf(mix(logf(tall ? 17100.f : 12600.f), logf(tall ? 695.f : 635.f), flight)) *
           (1 - .065f * smooth(1.60, 1.94, t));
    logo *= 1 - (tall ? .122f : .226f) * wide - .025f * ease(1.7, 3.3, t);
    float centerX = w * .5f, centerY = h * .5f;
    lx = centerX;
    ly = centerY - (tall ? 147 : 113) * wide;
    show = ease(1.32, 1.9, t);
    zoom = 1.f / sqrtf(1.f + sq((tall ? 1300.f : 1395.f) / logo));
    float aim = .51f * (bend(Z + 15) - X) * f / 15 * ratio;
    float fit = smooth(4030, 1300, logo);
    bank = mix(.090f * cosf(t * 4.05f + .05f), 0.f, lift);
    float rootX = mix(95.f, 130.f, smooth(3150, 1110, logo));
    float rootY = mix(170.f, 120.f, smooth(2980, 1110, logo));
    lx += (130 - rootX) * logo / 260;
    ly += (120 - rootY) * logo / 260;
    sx = mix(centerX - aim * (1 - lift),
             centerX -
                 .077f * (1960.f * logo / powf(powf(logo, 6.f) + powf(1960.f, 6.f), 1.f / 6.f)),
             fit);
    sy =
        mix(h * (tall ? .406f : .4f) + 26 * sinf(4.9f * t),
            centerY + .19f * (1670.f * logo / powf(powf(logo, 6.f) + powf(1670.f, 6.f), 1.f / 6.f)),
            fit) -
        (tall ? 147 : 113) * wide;
    sunR = mix((tall ? 166 : 142) + 16 * smooth(.1f, .96f, t), 198.f, lift);
    sunY = -28 + 23 * lift;
    focus = ease(1.43f, 1.85f, t);
  }
};
const int pad = 180;
struct World {
  Cam c;
  int width, height;
  Image a;
  float ox, oy, flare;
  int left, right, top, bottom;
  World(Cam C) : c(C), width(C.tall ? 1880 : 2520), height(C.tall ? 2700 : 2120), a(width, height) {
    ox = width / 2;
    oy = c.tall ? 1300 : 1150;
    left = 0;
    right = width - 1;
    top = 0;
    bottom = height - 1;
    flare = .86f * G((c.t - 1.04f) / .20f);
  }
  P proj(float x, float y, float z) {
    float s = c.f / max(.55f, z - c.Z);
    return {ox + (x - c.X) * s, oy + (c.Y - y) * s};
  }
  void sky() {
    float radius = c.sunR;
    float heat = .12f + .44f * flare;
    for (int j = top; j <= min(int(oy) + 32, bottom); j++) {
      float y = j - oy;
      float alt = -y / 600;
      float haze = G(y / 88), line = G(y / 7);
      float bias = G((y + 190) / 315);
      float arc = G((y + 8.f) / 40);
      float dy = y - c.sunY;
      float glint = G((y + 3.f) / 1.82f);
      for (int i = left; i <= right; i++) {
        float x = i - ox;
        float r2 = x * x + dy * dy;
        float d = sqrtf(r2), re = sqrtf(sq(x * .81f) + sq(y - x * .105f));
        float sun = smooth(radius + .6f, radius - .6f, d);
        float crimson = fastG(re * re / (552 * 552));
        C color = C{21, 5, 22} + C{70, 2, 31} * G((re - 193) / 580) + C{163, 11, 5} * crimson;
        color += C{69, 19, 6} * G((y + .12f * x) / 240);
        color += C{60, 19, 1} * (haze * G(x / 910));
        color += C{31, 72, 23} * fastG(r2 / 96780) + C{115, 46, 7} * fastG(r2 / 45450);
        color += C{67, 19, 6} * G((d - radius) / 42);
        color += C{40, 31, 23} * ((arc + haze) * G(x / 414));
        color += C{27, 45, 15} * (heat * G(d / 450));
        color += C{26, 15, 6} * (bias * G((x - 580) / 600));
        if (sun > 0) {
          C disc = mix(C{305, 200, 111}, C{341, 272, 204}, smooth(-radius, 6, dy));
          color = mix(color, disc, sun);
        }
        a.at(i, j) = color;
      }
    }
    Rand s{30818};
    for (int i = 0; i < 2600; i++) {
      float x = width * s(), y = oy * s(), r = .32f + 1.0f * sq(s());
      float b = sq(s()) * (.3f + .7f * sq(cosf(3 * c.t + 32 * s())));
      a.spot(x, y, r, C{124, 132, 114} * (b * smooth(40, 410, oy - y)));
    }
  }
  // Front-to-back height-field rasterization. Each slab sits at a fixed world depth.
  void cliffs() {
    vector<int> bottomOpen(width, bottom);
    for (int k = int(floorf((c.Z + .8f) / 1.08f)); k <= 348; k++) {
      for (int side : {-1, 1}) {
        float z = k * 1.08f, d = z - c.Z;
        if (d <= .55f)
          continue;
        float center = Cam::bend(z), half = Cam::breadth(z);
        float scale = c.f / d;
        float xx = ox + scale * (center + side * half - c.X);
        float base = oy + c.Y * scale;
        float f = smooth(0, 125, d);
        const float mist = 1 - G(d / 118);
        float near = smooth(41, 5, d);
        int hsh = 1023 * k + 117317 * side;
        float seed = rnd(hsh + 13), phase = 1.55f * side;
        float fall = G(d / 287);
        float depthAmp = .7f + .23f * sinf(.17f * z + phase) + .09f * cosf(.41f * z + phase);
        float sideLight = (.6f + .43f * cosf(z * .26f)) * fall;
        C stone = mix(C{17, 3, 15}, C{63, 4, 23}, f) + C{9, 5, 8} * seed;
        float last = base;
        float final = max(abs(xx), abs(width - xx)) / scale + 10;
        for (int j = -6; j < 207; j++) {
          float off = 0.89f * j + .004f * j * j;
          if (off > final)
            break;
          float n = fracRand(k, j, side);
          float worldX = off + half;
          float small = 1.28f * sinf(.136f * off + .31f * z + phase) +
                        .53f * cosf(.355f * z - .72f * off) +
                        .3f * sinf(z * .57f - .47f * off + 2.4f * side);
          float big = 3.7f * sinf(.14f * z + phase - .12f * off) +
                      6.2f * cosf(.086f * z + .081f * off + phase) +
                      2.23f * sinf(.31f * off - .175f * z + phase);
          float height =
              .60f * max(0.f, off - 1.4f) * (.21f + .79f * smooth(.3f, 17, off)) * depthAmp +
              smooth(1, 17, off) * big + smooth(0, 10, off) * (small + .71f * n);
          height = max(.022f * max(0, j), height);
          if (j < 0)
            height = 0;
          height *= smooth(0, 14, d) * fall *
                    mix(.83f, 1.02f, smooth(40.f, 301.f, abs(xx + side * scale * off - ox)));
          float y = base - height * scale;
          float xL = xx + side * scale * off;
          float xR = xx + side * scale * (off + 0.89f + .008f * j + .004f);
          int begin = max(0, (int)round(min(xL, xR))), end = min(width, (int)round(max(xL, xR)));
          if (begin >= end) {
            last = y;
            continue;
          }
          int yy = clamp(int(y), 0, bottom);
          if (y >= bottom + 1) {
            last = y;
            continue;
          }
          float rim = G(off / 10.45f) * .67f;
          float warm = .5f + .5f * cosf(z * .26f + phase + off * .06f);
          C body = stone + C{28, 6, 7} * (rim * warm) + C{8, 2, 6} * n;
          C fog = mix(C{221, 29, 42}, C{254, 105, 60}, G((xL - ox) / 200));
          float fogAmt = mist * (.45f + .55f * G((xL - ox) / 550));
          body = mix(body, fog, fogAmt);
          float hL = (.46f + .56f * warm) * (.62f + .38f * n) * (.66f + .34f * fall);
          C lip = mix(C{222, 33, 56}, C{271, 77, 60}, f) * hL + C{117, 42, 21} * rim;
          float lit = (n > .919f ? 1.f : 0.f) * (.65f + .35f * sinf(z * .4f + off + c.t * 4));
          lip += C{180, 152, 76} * lit;
          float fy = y - yy;
          float weight = clamp(1.06f + scale * .009f, .7f, 3.f);
          float shiny = (n > .7f ? .40f : .12f);
          for (int i = begin; i < end; i++) {
            int prev = bottomOpen[i];
            if (prev < yy)
              continue;
            bool edge = abs(i - xL) < .94f;
            float lightRun = n > .94f ? 1.f : 0.f;
            C b = body;
            if (edge)
              b += lip * shiny;
            for (int l = yy; l <= prev; l++) {
              float v = l - y;
              float line = sat(1 - abs(v) / weight);
              C color =
                  b + lip * (line + .19f * G(v * .28f)) + C{15, 3, 2} * (G(v * .09f) * sideLight);
              if (edge && y < last && l < last)
                color += lip * .54f;
              if (l == yy && fy > 0)
                color = mix(color, body + lip * .1f, fy * .52f);
              a.at(i, l) = color;
            }
            bottomOpen[i] = yy - 1;
          }
          last = y;
        }
      }
    }
  }
  static float fracRand(int k, int j, int side) { return rnd(k * 119129 + j * 1031 + side * 127); }
  void stream() {
    const int M = 8192;
    float noise[M], glow[M], band[M];
    for (int i = 0; i < M; i++) {
      float u = 2.f * i / M - 1.f;
      float v = sin(173.f * u + 3.2f * sinf(u * 12.7f)) + .55f * cosf(329.f * u - 8 * u * u) +
                .44f * sinf(617.f * u) + .34f * cosf(991 * u);
      float g = .5f + .5f * cosf(86 * u + 4 * cosf(15 * u));
      v *= .61f;
      noise[i] = v;
      glow[i] = sq(max(v, 0.f)) + .22f * sq(g) + .22f * sinf(47 * u) + .15f * cosf(106 * u + 2.21f);
      band[i] = .9f * cosf(19.4f * u + .7f) + .56f * sinf(13.6f * u - 3.2f) + .24f * cosf(56 * u);
    }
    for (int j = oy; j <= bottom; j++) {
      float v = max(.1f, j - oy);
      float depth = c.Y * c.f / v;
      float z = c.Z + depth;
      float scale = v / c.Y;
      float mid = ox + (Cam::bend(z) - c.X) * scale;
      float rad = Cam::breadth(z) * scale;
      float phase = sinf(min(250.f, z) * .143f + 3.f * c.t);
      float flick = cosf(min(z, 330.f) * .078f + c.t * 3.6f);
      float wave = sinf(z * .22f + c.t * 11 + sin(z * .034f) * 3);
      float raw = smooth(4, 150, rad);
      float overhead = G(v / 228.f);
      float bright = G(v / 82);
      float seam = 1 + scale * .019f;
      float flood = G((depth - 8.6f + (c.t - .805f) * 77.f) / 5.8f) * smooth(.17f, .64f, c.t);
      float mirror = G((v - 125) / 145);
      float threshold = G(v / 76);
      C reflected = {151, 98, 38};
      for (int i = left; i <= right; i++) {
        float x = i - ox;
        float u = (i - mid) / rad, b = abs(u), gap = abs(i - mid) - rad;
        if (gap > 0) {
          if (gap < 10 * seam)
            a.at(i, j) +=
                C{175, 47, 28} * (G(gap / (1.19f * seam)) + .27f * G(gap / (4.42f * seam)));
          else if (a.at(i, j).r < 1) {
            a.at(i, j) = C{36, 4, 25} + C{24, 4, 12} * G(gap / 166) + C{53, 15, 17} * G(v / 190);
          }
          continue;
        }
        float q = clamp(u + (.067f * phase + .043f * flick * u + .012f * wave) * (1 - u * u),
                        -.999f, .999f);
        int ix = int((q + 1) * M * .5f);
        float peak = glow[ix], vein = noise[ix];
        float inner = G((u + .135f * phase) / .47f);
        float sh = raw * (.46f + .54f * sq(1 - b * b));
        float light = raw * (peak * sh + .49f * vein + .28f * band[ix]);
        float ridge = G((b - .945f) / .016f) + .9f * G((b - .984f) / .009f);
        float current = .38f + .4f * inner + .2f * flick;
        float ribbon = G((q + .18f + .11f * phase) / .10f) + .66f * G((q - .58f) / .106f);
        C color = C{165, 4, 30} + C{32, 3, 28} * inner + C{38, 10, 7} * current +
                  C{35, 9, 9} * band[ix] * raw;
        color += C{70, 26, 13} * ribbon + C{160, 75, 40} * ridge;
        color += C{82, 41, 28} * max(-1.03f, light) + C{10, 9, 6} * max(0.f, light);
        color += reflected * (.49f * overhead + bright + G(x / 111) * G(v / 150));
        color += C{12, 33, 18} * (G(x / 75) * raw);
        color += C{78, 18, 3} * flare;
        color += C{132, 54, 11} * (flood * (.61f + .45f * inner + .22f * peak));
        color += C{134, 47, 25} * (G((q + .745f) / .009f) + G((q - .475f) / .018f)) *
                 (.53f + .38f * wave) * raw;
        color += C{10, 14, 4} * (mirror * G(x / 89));
        a.at(i, j) = color;
      }
    }
  }
  void sparks() {
    Rand gen{9926};
    for (int n = 0; n < 7150; n++) {
      float track = gen() * 2.f - 1, u = gen(), fr = gen(), v = gen(), amp = gen(), j = gen(),
            seed = gen();
      bool fly = n < 1710;
      float z = 2 + u * 143 - c.t * (fly ? 7.f : 18.f) * (1 + v);
      float d = z - c.Z;
      d -= floorf(d / 143) * 143;
      z = d + c.Z;
      if (d < .74f)
        continue;
      float x = Cam::bend(z) + track * Cam::breadth(z) * (fly ? 2.15f : .975f);
      float h = fly ? .31f + sq(fr) * 11.5f : .021f + .78f * fr * fr * fr;
      P head = proj(x, h, z);
      if (head.x < 0 || head.x >= width || head.y < 0 || head.y >= height)
        continue;
      float dz = (fly ? .18f : .22f) + powf(v, 5.f) * (fly ? 3.5f : 6.6f);
      dz *= 1 - .8f * c.brake;
      P tail =
          proj(mix(x, Cam::bend(z + dz) + track * Cam::breadth(z + dz), fly ? 0 : .87f), h, z + dz);
      float b = (.12f + sq(amp)) * (fly ? .91f : 1.21f) * smooth(126, 34, d);
      float radius = clamp(.31f + (j * j + .15f) * (fly ? 24 : 21) / d, .48f, 4.f);
      C light = mix(C{215, 41, 6}, C{321, 236, 147}, seed) * b;
      if (fly || v > .69f)
        a.line(head, tail, radius, light);
      else
        a.spot(head.x, head.y, radius, light);
      if (j > .60f)
        a.spot(head.x, head.y, radius * 3.7f, light * .18f);
    }
  }
  void make() {
    sky();
    cliffs();
    stream();
    sparks();
  }
};
void assemble(Image &res, float t, float gain) {
  int W = res.w, H = res.h;
  Cam c(W, H, t);
  World r(c);
  r.make();
  float cosR = cosf(c.bank) / c.zoom, sinR = sinf(c.bank) / c.zoom;
  float edge = 260 / c.logo;
  float typeAt = out(2.09f, 2.545f, t);
  float typeW = (c.tall ? 584.f : 517.f) * (.96f + .04f * typeAt);
  float typeY = c.ly + c.logo * .444f + (c.tall ? 83.f : 64.f) + typeW * .126f + (1 - typeAt) * 42;
  float vacuum = G((t - 1.43f) / .31f);
  float fall = G((t - 1.68f) / .19f);
  float ring = G((t - 1.68f) / .266f);
  for (int j = 0; j < H; j++) {
    float y = j + .5f - c.ly, py = j + .5f - c.sy;
    for (int i = 0; i < W; i++) {
      float x = i + .5f - c.lx, px = i + .5f - c.sx;
      float a = x * edge + 130, b = y * edge + 120;
      float d = mark.sample(a, b, -150) / edge;
      float m = smooth(-.68f, .68f, d);
      float rr = sq(x / (c.logo * .76f)) + sq((y - .24f * c.logo) / (c.logo * .6f));
      float horizon = fastG(rr);
      C color = C{12, 7, 12} + C{28, 3, 8} * horizon + C{26, 4, 4} * (fall * horizon) +
                C{14, 3, 8} * fastG(sq(x / 1150) + sq(y / 1050));
      if (m > 0) {
        float X = r.ox + px * cosR + py * sinR, Y = r.oy + py * cosR - px * sinR;
        C tone = r.a.sample(X, Y);
        float xx = X - r.ox, yy = Y - r.oy;
        float ray = G(yy / 2.8f) * G(xx / 704.f) + .34f * G(yy / 11.f) * G(xx / 524.f);
        float vig = fastG(sq(xx / 1350) + sq(yy / 1160));
        tone += C{113, 64, 19} * (ray * (.72f + .43f * r.flare));
        tone += C{54, 14, 3} * fastG(sq(xx / 330) + sq(yy / 86)) * .74f;
        // The compressed highlight across the horizon pulls the camera out of the canyon.
        float surge = G((t - 1.095f) / .145f);
        tone += C{99, 49, 18} * ((G(yy / 19.f) + .67f * G(yy / 2.8f)) * G(xx / 760.f) * surge);
        tone += C{20, 5, 2} * (surge * G(yy / 310));
        float spotX = 2.23f * (W * .5f - c.sx);
        float spotY = 2.23f * (H * .5f - c.sy);
        float fr = (G((px - spotX) / 48) * G((py - spotY) / 48) +
                    .72f * G((px - spotX * .72f) / 102) * G((py - spotY * .72f) / 102));
        tone += C{19, 10, 4} * (fr * (1 - c.lift));
        tone = tone * (.74f + .26f * vig);
        tone += C{62, 0, 13} * (c.focus * sat((135 - b) / 82));
        tone += C{58, 5, 8} * (c.focus * G((a - 65) / 150) * G((b - 120) / 80));
        if (d < 20) {
          float internal = G((d - 2.2f) / 2.4f);
          tone += C{54, 20, 13} * (internal * (.6f + 1.f * ring));
        }
        color = mix(color, tone, m);
      }
      if (d > -146 && d < 100) {
        float lit = .38f + .86f * G((b - 165) / 48) + .46f * G((a - 179 + 74 * (t - 1.74f)) / 37);
        color += C{120, 41, 22} *
                 ((1.42f * G(d / 1.41f) + .41f * G(d / 4) + .17f * G(d / 19) + .067f * G(d / 58)) *
                  lit * (.77f + .56f * ring));
      }
      if (c.t > 1.25f) {
        float sweep = 1.7f * G((t - 1.765f) / .264f);
        float travel = G((a - (-240 + 1200 * (t - 1.43f))) / 79);
        color += C{132, 54, 18} * (sweep * travel * (G(d / 2.3f) + .20f * G(d / 15)));
        color += C{32, 9, 4} *
                 (G((x + 58) / (c.logo * .53f)) * G((y - c.logo * .225f) / (c.logo * .29f)) * ring);
      }
      if (typeAt > 0 && abs(j - typeY) < typeW * .18f) {
        float X = (i - W * .5f) * 587.f / typeW + 298, Y = (j - typeY) * 587.f / typeW - 71;
        float opacity = smooth(.0f, .70f, (t - 2.075f) * 3.22f - X * .0009f);
        float hue = G((X - 1800 * (t - 2.145f)) / 135);
        color = mix(color, C{280, 253, 244} + C{0, 29, 35} * hue, opacity * word.sample(X, Y));
      }
      res.at(i, j) += color * gain;
    }
  }
}
void boxblur(Image &x, Image &tmp, int rad) {
  int w = x.w, h = x.h;
  float f = 1.f / (1 + rad * 2);
  for (int j = 0; j < h; j++) {
    C c;
    for (int i = -rad; i < w; i++) {
      int k = i + rad, l = i - rad - 1;
      c += x.at(min(k, w - 1), j);
      if (i > -rad)
        c = c - x.at(max(0, l), j);
      else
        c = c + x.at(0, j) * float(2 * rad);
      if (i >= 0)
        tmp.at(i, j) = c * f;
    }
  }
  for (int i = 0; i < w; i++) {
    C c;
    for (int j = -rad; j < h; j++) {
      int k = j + rad, l = j - rad - 1;
      c += tmp.at(i, min(k, h - 1));
      if (j > -rad)
        c = c - tmp.at(i, max(0, l));
      else
        c = c + tmp.at(i, 0) * float(2 * rad);
      if (j >= 0)
        x.at(i, j) = c * f;
    }
  }
}
inline float shoulder(float v) { return v <= 209 ? v : 255.f - 46.f / (1.f + (v - 209) / 46); }
void residual(Image &img, Cam &cam) {
  const float t = cam.t;
  if (t < 1.14f)
    return;
  Rand gen{9582};
  float u = out(1.28, 2.62, t);
  float emission = smooth(1.28, 1.75, t) * smooth(2.85, 1.83, t);
  for (int i = 0; i < 635; i++) {
    float a = gen() * 2 * pi, v = gen(), r = gen(), d = gen(), bright = gen(), src = gen();
    float dist = (113 + 280 * r * r + 193 * u * v) * 1.72f;
    float dx = cosf(a), dy = sinf(a) * .72f;
    float x = img.w * .5f + dx * dist,
          y = img.h * .5f + 37 + dy * dist - (t - 1.28f) * (37 * v + 26);
    float fade =
        emission * sq(bright) * (.43f + .56f * sq(sinf(5.4f * t + 8 * a))) * smooth(198, 330, dist);
    C light = mix(C{162, 26, 32}, C{255, 166, 66}, src) * (fade * .62f);
    float s = .41f + 1.32f * sq(d);
    auto trail = sq(src) * 7 * (1 - u);
    img.line({x, y}, {x - trail * dx, y - trail * dy}, s, light);
    img.spot(x, y, 3.85f * s, light * .11f);
  }
}
void finish(Image &p, int frame) {
  int w = p.w, h = p.h;
  Image q(w / 4, h / 4), tmp(w / 4, h / 4);
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      C c = p.at(i, j);
      q.at(i / 4, j / 4) += c * (sat((c.r + c.g * .85f - 160) * .005f) * .0625f);
    }
  boxblur(q, tmp, 2);
  boxblur(q, tmp, 2);
  Image bloom = q;
  boxblur(q, tmp, 9);
  boxblur(q, tmp, 9);
  Rand rand{uint32_t(9238719 + frame * 66781)};
  for (int j = 0; j < h; j++) {
    for (int i = 0; i < w; i++) {
      float u = (i - 1.5f) / 4, v = (j - 1.5f) / 4;
      C c = p.at(i, j) + bloom.sample(u, v) * .126f + q.sample(u, v) * .139f;
      float noise = (rand() + rand() - 1) * (2.9f + 1.75f * sat(c.r / 184));
      p.at(i, j) = C{shoulder(c.r), shoulder(c.g), shoulder(c.b)} + C{1, 1, 1} * noise;
    }
  }
}
int main(int argc, char **argv) {
  if (argc < 3 || !getenv("RIVER_OUT"))
    return 2;
  init();
  const string out = getenv("RIVER_OUT");
  bool tall = string(argv[1]) == "tall";
  int w = tall ? 1080 : 1920, h = tall ? 1920 : 1080;
  bool movie = string(argv[2]) == "movie";
  auto draw = [&](Pixels &pixels, int n) {
    float t = n / 60.f;
    Image frame(w, h);
    const int taps = n < 65 ? 8 : n < 96 ? 11 : n < 116 ? 3 : n < 150 ? 4 : 2;
    for (int i = 0; i < taps; i++) {
      float phase = (i + .5f) / taps - .5f;
      assemble(frame, t + phase * .5f / 60.f, 1.f / taps);
    }
    Cam c(w, h, t);
    residual(frame, c);
    finish(frame, n);
    // The title starts by pushing through the last rendered flight frame.
    if (n == 179 || !movie)
      frame.jpeg(out + "/" + to_string(n) + ".jpg", .97f);
    if (!movie)
      return;
    pixels.resize(w * h);
    auto channel = [](float c) { return uint32_t(clamp(c + .5f, 0.f, 255.f)); };
    for (int j = 0; j < w * h; ++j) {
      auto c = frame.buffer[j];
      pixels[j] = 0xff000000 | (channel(c.r) << 16) | (channel(c.g) << 8) | channel(c.b);
    }
  };
  return sequence(argc, argv, 0, 180, 4, draw, [](Pixels &, int) {});
}
