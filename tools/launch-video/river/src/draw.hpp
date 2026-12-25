#pragma once
#include <CoreGraphics/CoreGraphics.h>
#include <CoreText/CoreText.h>
#include <ImageIO/ImageIO.h>
#include <CoreFoundation/CoreFoundation.h>
#include <iostream>
#include <sstream>
#include <fstream>
#include <vector>
#include <string>
#include <cmath>
#include <algorithm>
#include <thread>
#include <map>
#include <atomic>
#include <array>
#include <chrono>
#include <mutex>
#include <condition_variable>
using namespace std;
using F = double;
using Pt = CGPoint;
using U = unsigned;
const F PI = M_PI, tau = PI * 2;
const U cream = 0xfff2e8, ice = 0xffffff, rose = 0xff4057, ember = 0xff6873, gold = 0xffae78,
        ink = 0x1d0814, coal = 0x10070f;
F sat(F x) { return max(0., min(1., x)); }
F mix(F a, F b, F x) { return a + (b - a) * x; }
F sq(F x) { return x * x; }
F g(F x) { return exp(-x * x); }
F u(F a, F b, F t) { return sat((t - a) / (b - a)); }
F s(F a, F b, F t) {
  F q = u(a, b, t);
  return q * q * (3 - 2 * q);
}
F e(F a, F b, F t) {
  F q = u(a, b, t);
  return q * q * q * (q * (q * 6 - 15) + 10);
}
F out(F a, F b, F t) { return 1 - sq(sq(1 - u(a, b, t))); }
F punch(F a, F b, F t) {
  F q = u(a, b, t) - 1;
  return (1 + q * q * (2.42 * q + 1.42));
}
F fr(F x) { return x - floor(x); }
U hash32(U a) {
  a ^= a >> 16;
  a *= 0x7feb352d;
  a ^= a >> 15;
  a *= 0x846ca68b;
  a ^= a >> 16;
  return a;
}
F rnd(int i) { return hash32((U)i) / 4294967296.; }
U tint(U a, U b, F t) {
  U r = 0;
  for (U i : {0, 8, 16})
    r |= (U)mix((a >> i) & 255, (b >> i) & 255, sat(t)) << i;
  return r;
}
U rgb(int r, int g, int b) {
  return clamp(r, 0, 255) * 65536 + clamp(g, 0, 255) * 256 + clamp(b, 0, 255);
}
string readAll(string p) {
  ifstream file(p);
  if (!file)
    throw runtime_error("missing " + p);
  return string(istreambuf_iterator<char>(file), {});
}
CFURLRef url(string path) {
  return CFURLCreateFromFileSystemRepresentation(NULL, (const UInt8 *)path.data(), path.size(),
                                                 false);
}
CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
CGImageRef img(string file) {
  auto path = url(file);
  auto src = CGImageSourceCreateWithURL(path, nullptr);
  CFRelease(path);
  if (!src)
    throw runtime_error(file);
  auto im = CGImageSourceCreateImageAtIndex(src, 0, nullptr);
  CFRelease(src);
  return im;
}
using Path = CGPathRef;
Path svg(const string &str) {
  auto p = str.c_str();
  auto n = [&]() {
    char *ee;
    double v = strtod(p, &ee);
    if (ee == p)
      throw runtime_error("svg");
    p = ee;
    return v;
  };
  auto q = CGPathCreateMutable();
  F x = 0, y = 0;
  while (*p) {
    char k = *p++;
    switch (k) {
    case 'M':
      x = n();
      y = n();
      CGPathMoveToPoint(q, NULL, x, y);
      while (*p == ' ') {
        x = n();
        y = n();
        CGPathAddLineToPoint(q, NULL, x, y);
      }
      break;
    case 'L':
      x = n();
      y = n();
      CGPathAddLineToPoint(q, NULL, x, y);
      break;
    case 'H':
      x = n();
      CGPathAddLineToPoint(q, NULL, x, y);
      break;
    case 'V':
      y = n();
      CGPathAddLineToPoint(q, NULL, x, y);
      break;
    case 'C': {
      F a = n(), b = n(), c = n(), d = n();
      x = n();
      y = n();
      CGPathAddCurveToPoint(q, NULL, a, b, c, d, x, y);
      break;
    }
    case 'Q': {
      F a = n(), b = n();
      x = n();
      y = n();
      CGPathAddQuadCurveToPoint(q, NULL, a, b, x, y);
      break;
    }
    case 'Z':
      CGPathCloseSubpath(q);
      break;
    case ' ':
      break;
    default:
      throw runtime_error("unknown svg");
    }
  }
  return q;
}
Path logo, word;
CTFontRef fonts[3];
CGImageRef joinFrame, sleeve;
void assets(const string &out) {
  auto svgdata = readAll("../../../examples/docs/public/favicon.svg");
  string d;
  size_t i = 0;
  while ((i = svgdata.find("<path d=\"", i)) != string::npos) {
    i += 9;
    d += svgdata.substr(i, svgdata.find('"', i) - i);
  }
  logo = svg(d);
  auto str = readAll("../src/glyphs.js");
  i = str.find("wordD=\"") + 7;
  word = svg(str.substr(i, str.find('"', i) - i));
  joinFrame = img(out + "/179.jpg");
  sleeve = img("media/sleeve.png");
  int k = 0;
  for (string file : {"Sora600", "Sora500", "Mono"}) {
    string f = "media/type/" + file + ".ttf";
    auto data = CGDataProviderCreateWithFilename(f.c_str());
    if (!data)
      throw runtime_error(f);
    auto font = CGFontCreateWithDataProvider(data);
    if (!font)
      throw runtime_error(f);
    fonts[k++] = CTFontCreateWithGraphicsFont(font, 1000, NULL, NULL);
    CGFontRelease(font);
    CGDataProviderRelease(data);
  }
}
struct Lettering {
  Path path;
  CGRect bounds;
  F adv;
  Lettering(string txt, int id, F tracking) {
    auto p = CGPathCreateMutable();
    auto str = CFStringCreateWithCString(0, txt.c_str(), kCFStringEncodingUTF8);
    auto props = CFDictionaryCreateMutable(0, 0, &kCFTypeDictionaryKeyCallBacks,
                                           &kCFTypeDictionaryValueCallBacks);
    CFDictionarySetValue(props, kCTFontAttributeName, fonts[id]);
    F trackingEm = tracking * 1000;
    auto kern = CFNumberCreate(0, kCFNumberDoubleType, &trackingEm);
    CFDictionarySetValue(props, kCTKernAttributeName, kern);
    auto as = CFAttributedStringCreate(0, str, props);
    auto line = CTLineCreateWithAttributedString(as);
    adv = CTLineGetTypographicBounds(line, NULL, NULL, NULL);
    auto runs = CTLineGetGlyphRuns(line);
    for (int i = 0; i < CFArrayGetCount(runs); ++i) {
      auto run = (CTRunRef)CFArrayGetValueAtIndex(runs, i);
      int n = CTRunGetGlyphCount(run);
      vector<CGGlyph> gs(n);
      vector<Pt> ps(n);
      CTRunGetGlyphs(run, {0, 0}, gs.data());
      CTRunGetPositions(run, {0, 0}, ps.data());
      auto f = (CTFontRef)CFDictionaryGetValue(CTRunGetAttributes(run), kCTFontAttributeName);
      for (int j = 0; j < n; j++) {
        auto shape = CTFontCreatePathForGlyph(f, gs[j], 0);
        if (shape) {
          auto tx = CGAffineTransformMake(1, 0, 0, -1, ps[j].x, -ps[j].y);
          CGPathAddPath(p, &tx, shape);
          CGPathRelease(shape);
        }
      }
    }
    bounds = CGPathGetPathBoundingBox(p);
    path = p;
    CFRelease(line);
    CFRelease(as);
    CFRelease(str);
    CFRelease(props);
    CFRelease(kern);
  }
};
Lettering &letters(string text, int id = 0, F tracking = -.055) {
  using Key = tuple<string, int, int>;
  static thread_local map<Key, Lettering> cache;
  Key key(text, id, lround(10000 * tracking));
  return cache.try_emplace(key, text, id, tracking).first->second;
}
struct Stop {
  double t;
  U c;
  double a = 1;
};
CGGradientRef grad(initializer_list<Stop> stops) {
  F comps[64], ts[16];
  int i = 0;
  for (auto st : stops) {
    ts[i] = st.t;
    for (int j = 0; j < 3; j++)
      comps[i * 4 + j] = ((st.c >> (16 - 8 * j)) & 255) / 255.;
    comps[i * 4 + 3] = sat(st.a);
    ++i;
  }
  return CGGradientCreateWithColorComponents(space, comps, ts, i);
}
int W, H;
bool T;
const U pixelFormat = kCGBitmapByteOrder32Little | (U)kCGImageAlphaPremultipliedFirst;
struct Draw {
  CGContextRef c;
  F w, h, x, y;
  F t;
  Draw(vector<U> &p, F time, int width = W, int height = H)
      : w(width), h(height), x(w / 2), y(h / 2), t(time) {
    p.resize(width * height);
    c = CGBitmapContextCreate(p.data(), width, height, 8, 4 * width, space, pixelFormat);
    CGContextTranslateCTM(c, 0, h);
    CGContextScaleCTM(c, 1, -1);
    CGContextSetLineCap(c, kCGLineCapRound);
    CGContextSetLineJoin(c, kCGLineJoinRound);
  }
  ~Draw() { CGContextRelease(c); }
  void save() { CGContextSaveGState(c); }
  void restore() { CGContextRestoreGState(c); }
  void move(F x, F y) { CGContextTranslateCTM(c, x, y); }
  void turn(F a) { CGContextRotateCTM(c, a); }
  void scale(F a, F b) { CGContextScaleCTM(c, a, b); }
  void scale(F a) { scale(a, a); }
  void pivot(F a, F b, F z, F rot = 0) {
    move(a, b);
    turn(rot);
    scale(z);
    move(-a, -b);
  }
  void blend() { CGContextSetBlendMode(c, kCGBlendModePlusLighter); }
  void alpha(F a) { CGContextSetAlpha(c, sat(a)); }
  void color(U co, F a = 1) {
    CGContextSetRGBFillColor(c, (co >> 16) / 255., (co >> 8 & 255) / 255., (co & 255) / 255.,
                             sat(a));
  }
  void pen(U co, F size, F a = 1) {
    CGContextSetRGBStrokeColor(c, (co >> 16) / 255., (co >> 8 & 255) / 255., (co & 255) / 255.,
                               sat(a));
    CGContextSetLineWidth(c, size);
  }
  void path(Path p) { CGContextAddPath(c, p); }
  void fill(U co, F a = 1) {
    color(co, a);
    CGContextFillPath(c);
  }
  void stroke(U co, F z = 1, F a = 1) {
    pen(co, z, a);
    CGContextStrokePath(c);
  }
  void begin(F a, F b) { CGContextMoveToPoint(c, a, b); }
  void to(F a, F b) { CGContextAddLineToPoint(c, a, b); }
  void close() { CGContextClosePath(c); }
  void line(F a, F b, F d, F e, U co, F z = 1, F op = 1) {
    begin(a, b);
    to(d, e);
    stroke(co, z, op);
  }
  void rect(F a, F b, F w, F h, U col, F op = 1) {
    color(col, op);
    CGContextFillRect(c, {{a, b}, {w, h}});
  }
  void mask() { CGContextClip(c); }
  void clip(F a, F b, F w, F h) { CGContextClipToRect(c, {{a, b}, {w, h}}); }
  void base(U co, F op = 1) { rect(0, 0, w, h, co, op); }
  void roundPath(F a, F b, F w, F h, F r) {
    r = min(r, min(w, h) * .5);
    auto p = CGPathCreateWithRoundedRect({{a, b}, {w, h}}, r, r, NULL);
    path(p);
    CGPathRelease(p);
  }
  void box(F a, F b, F w, F h, F r, U co, F op = 1) {
    roundPath(a, b, w, h, r);
    fill(co, op);
  }
  void circle(F a, F b, F r) { CGContextAddEllipseInRect(c, {{a - r, b - r}, {2 * r, 2 * r}}); }
  void dot(F a, F b, F r, U co, F op = 1) {
    color(co, op);
    CGContextFillEllipseInRect(c, {{a - r, b - r}, {2 * r, 2 * r}});
  }
  void linear(F a, F b, F d, F f, initializer_list<Stop> ls) {
    auto g = grad(ls);
    CGContextDrawLinearGradient(c, g, {a, b}, {d, f}, 3);
    CGGradientRelease(g);
  }
  void radial(F a, F b, F rx, F ry, initializer_list<Stop> ls) {
    if (rx < .01 || ry < .01)
      return;
    auto gr = grad(ls);
    save();
    move(a, b);
    scale(rx, ry);
    CGContextDrawRadialGradient(c, gr, {0, 0}, 0, {0, 0}, 1, 0);
    restore();
    CGGradientRelease(gr);
  }
  void haze(F a, F b, F rx, F ry, U co, F op = 1) {
    if (op < .002)
      return;
    radial(a, b, rx, ry, {{0, co, op}, {.36, co, op * .56}, {.73, co, op * .12}, {1, co, 0}});
  }
  void photo(CGImageRef im, F a, F b, F width, F height, F op = 1) {
    save();
    alpha(op);
    move(a, b + height);
    scale(1, -1);
    CGContextDrawImage(c, {{0, 0}, {width, height}}, im);
    restore();
  }
  void fit(Path p, F x, F y, F width, F align = .5) {
    auto b = CGPathGetPathBoundingBox(p);
    F z = width / b.size.width;
    auto m = CGAffineTransformMake(z, 0, 0, z, x - (b.origin.x + b.size.width * align) * z,
                                   y - CGRectGetMidY(b) * z);
    auto q = CGPathCreateCopyByTransformingPath(p, &m);
    path(q);
    CGPathRelease(q);
  }
  void mark(F x, F y, F size, U co = cream, F op = 1) {
    fit(logo, x, y, size);
    fill(co, op);
  }
  F measure(string text, F size, int id = 0, F tr = -.055) {
    return letters(text, id, tr).bounds.size.width * size * .001;
  }
  F typepath(string text, F a, F b, F size, int id = 0, F tr = -.055, F align = .5, F limit = 1e6,
             bool baseline = false) {
    auto &l = letters(text, id, tr);
    F z = min(size * .001, limit / max(.01, l.bounds.size.width));
    F ox = baseline ? a : a - (l.bounds.origin.x + l.bounds.size.width * align) * z;
    F oy = baseline ? b : b - CGRectGetMidY(l.bounds) * z;
    auto m = CGAffineTransformMake(z, 0, 0, z, ox, oy);
    auto q = CGPathCreateCopyByTransformingPath(l.path, &m);
    path(q);
    CGPathRelease(q);
    return z * l.adv;
  }
  void txt(string text, F a, F b, F size, U co = cream, F op = 1, int id = 0, F tr = -.055,
           F align = .5, F limit = 1e6) {
    if (text.empty() || op < .002)
      return;
    typepath(text, a, b, size, id, tr, align, limit);
    fill(co, op);
  }
  void mono(string text, F a, F b, F size, U co = cream, F op = 1, F align = .5, F limit = 1e6) {
    txt(text, a, b, size, co, op, 2, 0, align, limit);
  }
  void lit(string str, F a, F b, F size, F maxw, F op = 1, U tint = 0xffbbb1, int id = 0) {
    save();
    typepath(str, a, b, size, id, -.064, .5, maxw);
    mask();
    alpha(op);
    linear(a, b - size * .43, a + size * .08, b + size * .50, {{0, ice}, {.6, cream}, {1, tint}});
    restore();
  }
  void flare(F a, F b, F r, F op = 1) {
    if (op < .002)
      return;
    save();
    blend();
    haze(a, b, r * 1.7, r * .32, 0xff371d, op * .35);
    haze(a, b, r, .027 * r + 1, 0xff713a, .65 * op);
    haze(a, b, r * .30, r * .3, 0xff8053, .8 * op);
    haze(a, b, r * .092, r * .092, 0xffecd7, op);
    restore();
  }
  void arrow(F a, F b, F z, F press = 0) {
    save();
    move(a, b);
    scale(z * (1 - press * .18));
    turn(-.23);
    for (int j : {0, 1}) {
      begin(0, 0);
      to(4, 55);
      to(18, 42);
      to(26, 62);
      to(35, 58);
      to(27, 38);
      to(46, 36);
      close();
      if (!j)
        stroke(0x230813, 6, .95);
      else
        fill(ice);
    }
    restore();
  }
};
