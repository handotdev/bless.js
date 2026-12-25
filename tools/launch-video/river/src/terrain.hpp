#pragma once
#include <CoreGraphics/CoreGraphics.h>
#include <ImageIO/ImageIO.h>
#include <CoreFoundation/CoreFoundation.h>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <algorithm>
#include <iomanip>
#include <vector>
#include <string>
#include <fstream>
#include <iostream>
#include <chrono>
#include <thread>
#include <atomic>
#include <sstream>
using namespace std;
constexpr float pi = 3.14159265359f;
inline float sat(float v) { return min(1.f, max(0.f, v)); }
template <class T> inline T mix(T a, T b, float t) { return a + (b - a) * t; }
inline float sq(float v) { return v * v; }
inline float smooth(float a, float b, float t) {
  float u = sat((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}
inline float ease(float a, float b, float t) {
  float u = sat((t - a) / (b - a));
  return u * u * u * (10 + u * (-15 + 6 * u));
}
inline float out(float a, float b, float t) {
  float x = sat((b - t) / (b - a));
  return 1 - sq(sq(x));
}
inline float fastG(float x) {
  float f = 1 + .125f * x;
  return 1 / (sq(sq(sq(f))));
}
inline float G(float x) { return fastG(x * x); }
inline uint32_t hashkey(uint32_t h) {
  h ^= h >> 16;
  h *= 0x7feb352d;
  h ^= h >> 15;
  h *= 0x846ca68b;
  h ^= h >> 16;
  return h;
}
inline float rnd(int h) { return (hashkey(h) >> 8) * 5.96046448e-8f; }
struct Rand {
  unsigned seed;
  float operator()() {
    seed = seed * 1664525 + 1013904223;
    return float(seed >> 8) * 5.96046448e-8f;
  }
};
struct C {
  float r = 0, g = 0, b = 0;
  inline C operator+(const C &c) const { return {r + c.r, g + c.g, b + c.b}; }
  inline C operator-(const C &c) const { return {r - c.r, g - c.g, b - c.b}; }
  inline C operator*(float t) const { return {r * t, g * t, b * t}; }
  inline void operator+=(const C &c) {
    r += c.r;
    g += c.g;
    b += c.b;
  }
};
struct P {
  float x, y;
};
struct Image {
  int w, h;
  vector<C> buffer;
  Image(int W, int H) : w(W), h(H), buffer(w * h) {}
  inline C &at(int x, int y) { return buffer[y * w + x]; }
  inline C sample(float x, float y) {
    x = clamp(x, 0.f, w - 1.002f);
    y = clamp(y, 0.f, h - 1.002f);
    int a = int(x), b = int(y);
    float f = x - a;
    C *r = &at(a, b);
    return mix(mix(r[0], r[1], f), mix(r[w], r[w + 1], f), y - b);
  }
  void spot(float x, float y, float r, C light) {
    float s = 1 / max(.18f, r * r);
    int w0 = max(0, int(x - 2 * r - 1)), w1 = min(w - 1, int(x + 2 * r + 1));
    int h0 = max(0, int(y - 2 * r - 1)), h1 = min(h - 1, int(y + 2 * r + 1));
    for (int j = h0; j <= h1; j++)
      for (int i = w0; i <= w1; i++) {
        float d = s * (sq(i - x) + sq(j - y));
        if (d < 4)
          at(i, j) += light * (fastG(d) - .039f);
      }
  }
  void line(P a, P b, float r, C col) {
    float dx = b.x - a.x, dy = b.y - a.y;
    auto len = sqrtf(dx * dx + dy * dy);
    if (len < 1.1f) {
      spot(a.x, a.y, r, col);
      return;
    }
    int n = min(380, int(len / max(.84f, r * .87f)) + 1);
    C clr = col * (len / n / (1.55f * r));
    for (int i = 0; i < n; i++) {
      float q = (i + .5f) / n;
      float x = a.x + dx * q, y = a.y + dy * q;
      if (x >= -4 && x < w + 4 && y >= -4 && y < h + 4)
        spot(x, y, r, clr * (.1f + 1.35f * (1 - q * q)));
    }
  }
  void jpeg(string name, float q = .986f) {
    vector<uint8_t> rgb(w * h * 3);
    for (int i = 0; i < w * h; i++) {
      C c = buffer[i];
      rgb[3 * i] = uint8_t(clamp(c.r + .5f, 0.f, 255.f));
      rgb[3 * i + 1] = uint8_t(clamp(c.g + .5f, 0.f, 255.f));
      rgb[3 * i + 2] = uint8_t(clamp(c.b + .5f, 0.f, 255.f));
    }
    CGDataProviderRef provider = CGDataProviderCreateWithData(NULL, rgb.data(), rgb.size(), NULL);
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGImageRef im = CGImageCreate(w, h, 8, 24, w * 3, space, (CGBitmapInfo)kCGImageAlphaNone,
                                  provider, NULL, false, kCGRenderingIntentDefault);
    auto url = CFURLCreateFromFileSystemRepresentation(NULL, (const UInt8 *)name.c_str(),
                                                       name.size(), false);
    auto write = CGImageDestinationCreateWithURL(url, CFSTR("public.jpeg"), 1, NULL);
    auto prop = CFDictionaryCreateMutable(NULL, 0, &kCFTypeDictionaryKeyCallBacks,
                                          &kCFTypeDictionaryValueCallBacks);
    CFNumberRef quality = CFNumberCreate(NULL, kCFNumberFloatType, &q);
    CFDictionarySetValue(prop, kCGImageDestinationLossyCompressionQuality, quality);
    CGImageDestinationAddImage(write, im, prop);
    if (!CGImageDestinationFinalize(write)) {
      cerr << "cannot save " << name << endl;
      exit(1);
    }
    CFRelease(prop);
    CFRelease(quality);
    CFRelease(write);
    CFRelease(url);
    CGImageRelease(im);
    CGColorSpaceRelease(space);
    CGDataProviderRelease(provider);
  }
};
string readAll(string f) {
  ifstream in(f);
  if (!in)
    throw runtime_error("Missing " + f);
  return string(istreambuf_iterator<char>(in), {});
}
struct Shape {
  int w, h;
  float factor, cx, cy;
  vector<float> data;
  void setup(vector<string> paths, int width, int height, float f, float x0, float y0) {
    w = width;
    h = height;
    cx = x0;
    cy = y0;
    factor = f;
    vector<uint8_t> alpha(w * h, 0);
    auto space = CGColorSpaceCreateDeviceGray();
    auto g = CGBitmapContextCreate(alpha.data(), w, h, 8, w, space, kCGImageAlphaNone);
    CGContextTranslateCTM(g, 0, h);
    CGContextScaleCTM(g, f, -f);
    CGContextTranslateCTM(g, -x0, -y0);
    CGContextSetGrayFillColor(g, 1, 1);
    for (auto d : paths) {
      auto p = d.c_str();
      auto v = [&]() {
        char *e;
        float x = strtof(p, &e);
        if (e == p)
          throw runtime_error("Bad SVG");
        p = e;
        return x;
      };
      float x = 0, y = 0;
      while (*p) {
        char cmd = *p++;
        switch (cmd) {
        case 'M':
          x = v();
          y = v();
          CGContextMoveToPoint(g, x, y);
          while (*p == ' ') {
            x = v();
            y = v();
            CGContextAddLineToPoint(g, x, y);
          }
          break;
        case 'L':
          x = v();
          y = v();
          CGContextAddLineToPoint(g, x, y);
          break;
        case 'H':
          x = v();
          CGContextAddLineToPoint(g, x, y);
          break;
        case 'V':
          y = v();
          CGContextAddLineToPoint(g, x, y);
          break;
        case 'C': {
          float xa = v(), ya = v(), xb = v(), yb = v();
          x = v();
          y = v();
          CGContextAddCurveToPoint(g, xa, ya, xb, yb, x, y);
          break;
        }
        case 'Q': {
          float xa = v(), ya = v();
          x = v();
          y = v();
          CGContextAddQuadCurveToPoint(g, xa, ya, x, y);
          break;
        }
        case 'Z':
          CGContextClosePath(g);
          break;
        case ' ':
          break;
        default:
          throw runtime_error("Unexpected SVG " + string(1, cmd));
        }
      }
      CGContextFillPath(g);
    }
    CGContextRelease(g);
    CGColorSpaceRelease(space);
    data.resize(w * h);
    for (int i = 0; i < w * h; i++)
      data[i] = alpha[i] / 255.f;
  }
  void distanceField() {
    auto old = data;
    for (int j = 0; j < h; j++)
      for (int i = 0; i < w; i++) {
        const int n = j * w + i;
        auto s = old[n];
        data[n] = s > 0 && s < 1 ? abs(s - .5f) : 1e5f;
        if (s >= .5f && ((i && old[n - 1] < .5f) || (i + 1 < w && old[n + 1] < .5f) ||
                         (j && old[n - w] < .5f) || (j + 1 < h && old[n + w] < .5f)))
          data[n] = min(.5f, data[n]);
      }
    for (int k : {1, -1})
      for (int j = 0; j < h; j++)
        for (int i = 0; i < w; i++) {
          int x = k == 1 ? i : w - 1 - i, y = k == 1 ? j : h - 1 - j;
          float *a = &data[y * w + x];
          if (i)
            *a = min(*a, a[-k] + 1);
          if (j) {
            *a = min(*a, a[-w * k] + 1);
            if (i)
              *a = min(*a, a[-(w + 1) * k] + 1.41421356f);
            if (i < w - 1)
              *a = min(*a, a[-(w - 1) * k] + 1.41421356f);
          }
        }
    for (int i = 0; i < w * h; i++)
      data[i] *= (old[i] < .5f ? -1 : 1) / factor;
  }
  inline float sample(float x, float y, float outside = 0) const {
    x = (x - cx) * factor - .5f;
    y = (y - cy) * factor - .5f;
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1)
      return outside;
    int X = int(x), Y = int(y);
    float u = x - X, v = y - Y;
    auto d = &data[Y * w + X];
    return mix(mix(*d, d[1], u), mix(d[w], d[w + 1], u), v);
  }
};
Shape mark, word;
void init() {
  auto svg = readAll("../../../examples/docs/public/favicon.svg");
  vector<string> list;
  size_t i = 0;
  while ((i = svg.find("<path d=\"", i)) != string::npos) {
    i += 9;
    list.push_back(svg.substr(i, svg.find('"', i) - i));
  }
  mark.setup(list, 1720, 1620, 5, -42, -42);
  mark.distanceField();
  auto letters = readAll("../src/glyphs.js");
  auto j = letters.find("wordD=\"") + 7;
  word.setup({letters.substr(j, letters.find('"', j) - j)}, 2432, 672, 4, -5, -155);
}
