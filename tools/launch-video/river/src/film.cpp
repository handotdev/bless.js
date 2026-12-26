#include "draw.hpp"
#include "frames.hpp"
#include "open.hpp"
#include "proof.hpp"
#include "stylus.hpp"
#include "race.hpp"
#include "loading.hpp"
#include "take.hpp"
#include "delivery.hpp"
#include "features.hpp"
#include "ship.hpp"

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

// The first and last shots belong to one negative-to-positive camera move.
// Print the same vector mark once over both surfaces throughout the match.
// The signature and sleeve use the original shot clock for registration.
void loadRecord(Draw &d, F at) {
  pressing::Lens lens(at);
  pressing::loadRecord(d, at);
  if (at < -.19) {
    Pixels layer;
    Draw card(layer, at + 48.);
    sheet(card);
    auto pos = lens.stamp();
    card.mark(pos.x, pos.y, (T ? 342. : 300.) * .298, blush, 1);
    if (at < -.73) {
      card.save();
      card.alpha(1 - s(-1.245, -.835, at));
      CGContextBeginTransparencyLayer(card.c, nullptr);
      signature(card, 48. + at, false);
      CGContextEndTransparencyLayer(card.c);
      card.restore();
    }
    // The surface comes up behind the lettering first, then across the
    // grooves. Keep the lower part dark until the prompt has cleared.
    auto out = (U *)CGBitmapContextGetData(d.c);
    for (int j = 0; j < H; j++) {
      F delay = .211 * s(.29, .63, F(j) / H);
      F p = e(-1.01 + delay, -.42 + delay, at);
      for (int i = 0; i < W; i++) {
        int k = j * W + i;
        out[k] = 0xff000000 | tint(layer[k], out[k], p);
      }
    }
  }
}
// Playback seconds. Picture and mix use the same 120 BPM grid.
void expose(Pixels &pixels, F sec) {
  Draw d(pixels, sec);
  if (sec < 2. || sec >= 36.73) {
    loadRecord(d, sec < 2. ? sec : sec - 38.);
    return;
  }
  if (sec < 9.77) {
    take::shot(d, sec);
    return;
  }
  if (sec < measure::Step::handoff) {
    blackPaper(d);
    if (sec < 15.305) {
      if (sec < 10.4)
        take::shot(d, sec);
      else {
        measure::Chart chart;
        F q = measure::pan(sec);
        F L = mix(T ? 104 : 196, chart.L, q);
        F y = mix(firstRule(), chart.top, q);
        d.line(L, y, W - L, y, blush, 2.54, 1 - s(16.269, 16.51, sec));
      }
      d.t = sec + 1;
      race(d);
    } else if (sec < 16.93) {
      measure::Chart chart;
      d.line(chart.L, chart.top, W - chart.L, chart.top, blush, 2.54, 1 - s(16.269, 16.51, sec));
    }
    measure::evidence(d, sec);
    if (sec > 14.47)
      measure::delivery(d, sec);
    return;
  }
  if (sec < 27.25) {
    features(d, sec);
    return;
  }
  package(d, sec);
}
void render(Pixels &frame, int n) {
  const F sec = n / F(framesPerSecond());
  // Sample physical moves. Keep type changes and the macro edit sharp.
  const bool fast =
      (sec < 2. || sec > 37.41) || (sec > 2.66 && sec < 3.89) || (sec > 4.55 && sec < 5.43) ||
      (sec > 6.56 && sec < 7.34) || (sec > 9.00 && sec < 10.35) || (sec > 10.79 && sec < 10.96) ||
      (sec > 12.30 && sec < 13.32) || (sec > 14.44 && sec < 15.37) || (sec > 16.43 && sec < 17.4) ||
      (sec > 18.08 && sec < 18.79) || (sec > 19.66 && sec < 20.09) ||
      (sec > 20.68 && sec < 22.35) || (sec > 22.93 && sec < 23.84) ||
      (sec > 26.17 && sec < 27.65) || (sec > 27.86 && sec < 29.20) ||
      (sec > 30.36 && sec < 31.20) || (sec > 32.47 && sec < 33.39) ||
      (sec > 35.79 && sec < 36.24);
  if (fast) {
    // Four uniform samples, equivalent to a 120-degree shutter.
    F radius = .125 / framesPerSecond();
    Pixels tmp;
    auto average = [](U l, U r) { return (l & r) + (((l ^ r) & 0xfefefefe) >> 1); };
    expose(frame, sec - radius);
    expose(tmp, sec - radius / 3);
    for (int i = 0; i < W * H; i++)
      frame[i] = average(frame[i], tmp[i]);
    expose(tmp, sec + radius / 3);
    Pixels last;
    expose(last, sec + radius);
    for (int i = 0; i < W * H; i++)
      frame[i] = average(frame[i], average(tmp[i], last[i]));
  } else
    expose(frame, sec);
  // A continuous paper surface. Let the printed grain sit still.
  F weight = 1.58;
  for (int j = 0; j < H; j++)
    for (int i = 0; i < W; i++) {
      int k = j * W + i;
      U p = frame[k], z = hash32(k);
      F v = weight * (((z & 255) + int(z >> 8 & 255)) / 255. - 1) + .5;
      frame[k] = 0xff000000 | rgb((p >> 16 & 255) + v, (p >> 8 & 255) + v, (p & 255) + v);
    }
}
int main(int argc, char **argv) {
  if (argc < 3 || !getenv("RIVER_OUT"))
    return 2;
  const string out = getenv("RIVER_OUT");
  Q = string(argv[1]) == "square";
  T = Q || string(argv[1]) == "tall";
  W = T ? 1080 : 1920;
  H = T && !Q ? 1920 : 1080;
  assets();
  featureAssets();

  return sequence(argc, argv, 0, 38 * framesPerSecond(), render,
                  [&](Pixels &p, int n) { jpg(p, out + "/" + to_string(n) + ".jpg"); });
}
