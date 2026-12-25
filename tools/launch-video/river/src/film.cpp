#include "draw.hpp"
#include "frames.hpp"
#include "open.hpp"
#include "proof.hpp"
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
void expose(Pixels &pixels, F t) {
  Draw d(pixels, t);
  if (t <= 10.36)
    pageOne(d);
  if (t > 9.43)
    demo(d);
}

// Sample motion inside the frame instead of adding glow or blurring the typography.
void render(Pixels &frame, int n) {
  const F t = n / 60.;
  const bool fast = (t > 9.43 && t < 10.4) || (t > 12.55 && t < 13.38) ||
                    (t > 14.69 && t < 15.44) || (t > 18.09 && t < 18.94) ||
                    (t > 19.08 && t < 21.33) || (t > 22.61 && t < 23.84);
  const bool slide = (t > 3.50 && t < 4.41) || (t > 6.56 && t < 7.43) || (t > 25.06 && t < 26.34);
  if (fast || slide) {
    // Four uniform samples with a 120-degree shutter on physical objects.
    F radius = (fast ? .128 : .086) / 60.;
    Pixels tmp;
    auto average = [](U l, U r) { return (l & r) + (((l ^ r) & 0xfefefefe) >> 1); };
    expose(frame, t - radius);
    expose(tmp, t - radius / 3);
    for (int i = 0; i < W * H; i++)
      frame[i] = average(frame[i], tmp[i]);
    expose(tmp, t + radius / 3);
    Pixels last;
    expose(last, t + radius);
    for (int i = 0; i < W * H; i++)
      frame[i] = average(frame[i], average(tmp[i], last[i]));
  } else
    expose(frame, t);
  // A continuous paper surface. Let the printed grain sit still.
  F weight = 1.58 * e(3, 3.64, n / 60.);
  if (n < 181)
    return;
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
  T = string(argv[1]) == "tall";
  W = T ? 1080 : 1920;
  H = T ? 1920 : 1080;
  assets(out);

  return sequence(argc, argv, 180, 1800, 6, render,
                  [&](Pixels &p, int n) { jpg(p, out + "/" + to_string(n) + ".jpg"); });
}
