#include "draw.hpp"
#include "frames.hpp"
#include "open.hpp"
#include "proof.hpp"
#include "ship.hpp"
#include "box.hpp"
void jpg(vector<U> &frame, string file) {
  auto provider = CGDataProviderCreateWithData(NULL, frame.data(), frame.size() * 4, NULL);
  auto im = CGImageCreate(W, H, 8, 32, W * 4, space, pixelFormat, provider, NULL, true,
                          kCGRenderingIntentDefault);
  auto u = url(file);
  auto writer = CGImageDestinationCreateWithURL(u, CFSTR("public.jpeg"), 1, 0);
  auto prop = CFDictionaryCreateMutable(NULL, 0, &kCFTypeDictionaryKeyCallBacks,
                                        &kCFTypeDictionaryValueCallBacks);
  float q = .94;
  CFNumberRef quality = CFNumberCreate(NULL, kCFNumberFloatType, &q);
  CFDictionarySetValue(prop, kCGImageDestinationLossyCompressionQuality, quality);
  CGImageDestinationAddImage(writer, im, prop);
  if (!CGImageDestinationFinalize(writer))
    throw runtime_error("jpeg write");
  CFRelease(u);
  CFRelease(writer);
  CFRelease(prop);
  CFRelease(quality);
  CGDataProviderRelease(provider);
  CGImageRelease(im);
}
void light(vector<U> &img, int n) {
  // Diffuse the highlights outwards, preserving the fine shapes in front.
  int w = W / 4, h = H / 4;
  typedef float V __attribute__((ext_vector_type(4)));
  vector<V> a(w * h), tmp(w * h);
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) {
      V sums = {0, 0, 0, 0};
      U *px = img.data() + y * 4 * W + x * 4;
      for (int j = 0; j < 4; j += 2)
        for (int i = 0; i < 4; i += 2) {
          U v = px[j * W + i];
          float R = (v >> 16) & 255, G = (v >> 8) & 255, B = v & 255;
          float k = max(0.f, (.64f * R + .33f * G + .03f * B - 99) * .00157f);
          sums += V{B, G, R, 0} * k;
        }
      a[x + w * y] = sums;
    }
  for (int r : {4, 4, 6})
    for (int axis : {0, 1}) {
      int len = axis ? h : w, lines = axis ? w : h, str = axis ? w : 1;
      for (int j = 0; j < lines; j++) {
        int off = axis ? j : j * w;
        V sum = {};
        for (int i = -r; i < len; i++) {
          sum += a[off + clamp(i + r, 0, len - 1) * str];
          if (i > 0)
            sum -= a[off + max(0, i - r - 1) * str];
          if (i >= 0)
            tmp[off + i * str] = sum / (2 * r + 1.f);
        }
      }
      a.swap(tmp);
    }
  float mult = n >= 600 && n < 780 ? .028f : .153f;
  for (int j = 0; j < H; j++) {
    int y = j / 4, dy = y < h - 1 ? w : 0;
    V *p = a.data() + y * w;
    float b = (j % 4) * .25f;
    for (int i = 0; i < W; i++) {
      int x = i / 4, dx = x < w - 1;
      float h = (i % 4) * .25f;
      V A = p[x] + (p[x + dx] - p[x]) * h, B = p[x + dy] + (p[x + dy + dx] - p[x + dy]) * h;
      V l = (A + (B - A) * b) * mult;
      U k = j * W + i, m = img[k];
      int r = (m >> 16) & 255, g = (m >> 8) & 255, bl = m & 255;
      U noise = hash32(k + (n % 19) * 971473);
      float grain = (((noise & 255) + int((noise >> 8) & 255)) * .011f - 2.8f);
      img[k] = 0xff000000 | rgb(r + l.z * (1 - r * .0039f) + .5f + grain,
                                g + l.y * (1 - g * .0039f) + .5f + grain,
                                bl + l.x * (1 - bl * .0039f) + .5f + grain);
    }
  }
}
void scene(vector<U> &frame, F time) {
  Draw d(frame, time);
  if (time < 4.92)
    speed(d);
  else if (time < 6.94)
    glass(d);
  else if (time < 10)
    race(d);
  else if (time < 13)
    zero(d);
  else if (time < 15)
    wall(d);
  else if (time < 19)
    react(d);
  else if (time < 23)
    binary(d);
  else if (time < 26)
    ship(d);
  else
    endcard(d);
  for (F at : {4.925, 6.955, 9.99, 14.995, 18.995, 23., 26.}) {
    F dt = time - at;
    if (abs(dt) > .21)
      continue;
    F A = g(dt / .048);
    if (at == 23. || at == 26.) {
      d.haze(W * .5, H * .59, W * 1.49, H * 1.72, 0xffdf97, .93 * g(dt / (at == 23 ? .059 : .075)));
      d.flare(W * .5, H * .59, 1560, .94 * A);
      continue;
    }
    if (at > 18.9) {
      d.haze(W * .5, H * .5, 1104, 875, 0xdf1b26, .69 * A);
      d.flare(W * .5, H * .5, 504, .68 * A);
      continue;
    }
    if (at > 14.8) {
      d.haze(W * .5, H * .41, 1155, 1100, 0xff6541, .56 * A);
      d.flare(W * .5, H * .41, 664, .77 * A);
      continue;
    }
    if (at == 9.99)
      d.base(0xffedde, .98 * g(dt / .08));
    else {
      d.haze(W * .52, H * .525, 1980, 1320, 0xff5228, .34 * A);
      F p = u(-.172, .172, dt);
      d.save();
      d.blend();
      d.move(W * (p * 1.8 - .4), H * .5);
      d.turn(-.23);
      d.haze(0, 0, 624, H * 1.25, 0xff1f28, .68 * g(dt / .086));
      d.haze(0, 0, 104, H * 1.15, 0xffae73, .71 * g(dt / .081));
      for (int i = 0; i < 27; i++)
        d.line(-216 + 16 * i, -H, -216 + 16 * i, H, 0xff7048, rnd(i) * 3, .26 * A);
      d.restore();
    }
  }
}
void render(vector<U> &frame, int n) {
  F t = n / 60.;
  bool fast = t < 3.55 || (t > 4.68 && t < 5.45) || (t > 6.61 && t < 7.48) ||
              (t > 9.73 && t < 10.36) || (t > 12.76 && t < 13.77) || (t > 14.58 && t < 15.43) ||
              (t > 18.69 && t < 21.34) || (t > 22.67 && t < 23.69) || (t > 25.73 && t < 26.46);
  if (!fast || n == 600 || n == 780 || n == 900 || n == 1140 || n == 1380 || n == 1560)
    scene(frame, t);
  else {
    vector<U> f2;
    F shutter = t < 7 ? .071 : .109;
    scene(frame, max(3., t - shutter / 60));
    scene(f2, t + shutter / 60);
    for (int i = 0; i < W * H; i++) {
      U a = frame[i], b = f2[i];
      frame[i] = (a & b) + (((a ^ b) & 0xfefefefe) >> 1);
    }
  }
  light(frame, n);
}
int main(int argc, char **argv) {
  if (argc < 3 || !getenv("RIVER_OUT"))
    return 2;
  const string out = getenv("RIVER_OUT");
  T = string(argv[1]) == "tall";
  W = T ? 1080 : 1920;
  H = T ? 1920 : 1080;
  assets(out);
  Relief glassTitle("Blood.", 1728);
  blood = &glassTitle;
  return sequence(argc, argv, 180, 1800, 6, render,
                  [&](Pixels &p, int n) { jpg(p, out + "/" + to_string(n) + ".jpg"); });
}
