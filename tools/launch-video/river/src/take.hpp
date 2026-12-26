#pragma once
// One continuous move from the tip to the timing rule. Each of the
// three tracks is a bundle of bright-cut lines with its own depth.
namespace take {
using namespace pressing;
struct Scene {
  F t, leave, fold, orbit, tight, release, stamp, turn, fall, rule, px, py, reactY, datum, beat,
      height;
  F tx, ty, cy, radius;
  Scene(F seconds) : t(seconds) {
    leave = e(3.04, 3.615, t);
    stamp = e(3.24, 3.87, t);
    fold = e(4.635, 5.435, t);
    orbit = s(5.02, 6.985, t);
    tight = e(6.56, 7.37, t);
    turn = e(6.54, 7.17, t);
    release = e(9.271, 9.839, t);
    fall = s(9.08, 9.59, t);
    rule = e(9.62, 10.39, t);
    px = mix(W * .5, T ? 540. : 502., fold);
    reactY = Q ? 328 : T ? 674 : 536;
    datum = stageWater();
    cy = mix(reactY, T ? datum : 757., tight);
    py = mix(H * (T ? .503 : .525), cy, fold);
    height = (T ? 403 : 417) * (1. - release);
    tx = px;
    ty = mix(py, mix(Q ? 255. : T ? 575. : 433., datum, fall), tight);
    F hit = t - round((t - 3.) * 2) * .5 - 3;
    beat = g((hit - .033) / .135);
    radius = (Q ? 243 : T ? 316 : 337) * (1. + beat * .0095);
  }
};
// Reuse the physical camera through the landing. The next surface rises
// from the exact point of contact, carrying the groove across the frame.
void physical(Draw &d, const Scene &s) {
  deck::Lens lens(s.t - 2.);
  F away = e(3.056, 3.716, s.t);
  lens.sx += away * W * .71;
  lens.sy -= away * H * .26;
  lens.y = lens.sy - lens.f * lens.eye / lens.focus;
  deck::macroShot(d, lens);
}
struct RibbonPoint {
  float x, y, z, bright, span;
};
// Reflections along the wall of a groove. A grazing front light leaves
// one lip bright. Narrow black cuts between wires keep the vinyl texture.
struct TrackBuffer {
  U *dst;
  vector<float> depth;
  TrackBuffer(Draw &d) : dst((U *)CGBitmapContextGetData(d.c)), depth(W * H, -1e5f) {}
  void line(RibbonPoint a, RibbonPoint b, float radius, float alpha, float gold, float threads) {
    float vx = b.x - a.x, vy = b.y - a.y;
    float inv = 1.f / (vx * vx + vy * vy + .00001f);
    float rr = radius + 1.f;
    int x0 = max(0, int(min(a.x, b.x) - rr)), x1 = min(W - 1, int(max(a.x, b.x) + rr));
    int y0 = max(0, int(min(a.y, b.y) - rr)), y1 = min(H - 1, int(max(a.y, b.y) + rr));
    if (x0 > x1 || y0 > y1)
      return;
    float iv = 1.f / sqrtf(vx * vx + vy * vy + .00001f);
    // For each scanline clip to the normal extrusion of this segment.
    for (int j = y0; j <= y1; j++) {
      float dy = j + .5f - a.y;
      int low = x0, hi = x1;
      if (fabsf(vy) * iv > .41f) {
        float xx = a.x + dy * vx / vy;
        float wd = rr / (iv * fabsf(vy));
        low = max(low, int(xx - wd));
        hi = min(hi, int(xx + wd) + 1);
      }
      for (int i = low; i <= hi; i++) {
        float dx = i + .5f - a.x;
        float t = (dx * vx + dy * vy) * inv;
        if (t < -.09f || t > 1.09f)
          continue;
        float h = (vx * dy - vy * dx) * iv;
        float z = a.z + (b.z - a.z) * t - .072f * fabsf(h);
        int k = j * W + i;
        if (z <= depth[k])
          continue;
        float span = radius * (a.span + t * (b.span - a.span));
        float outside = fabsf(h) - span;
        if (outside > .64f)
          continue;
        float v = h / max(.02f, span);
        float aa = amt(.58f - outside);
        float amount = alpha * aa;
        float V = amt(.5f + .5f * v);
        float co = cosf(V * threads * float(tau));
        float shade = .52f + v * .17f + .19f * co + .24f * peak(v, -.66, .28);
        float dark = smooth(-.58, -.99, co) * smooth(2, 11, span);
        shade *= 1 - .72f * dark;
        float white = peak(v, -.78f, .076f) + .68f * peak(v, .32, .124f);
        float rim = peak(v, .88f, .07f);
        float bz = a.bright + t * (b.bright - a.bright);
        float key = bz * shade;
        float skim = (white * 83 + rim * 151) * bz + 171 * (max(0.f, bz - .86f)) * shade;
        U col = paint(49 + 256 * key + skim, 12 + (64 + gold * 57) * key + skim * .91f,
                      23 + (83 + gold * 16) * key + skim * .79f);
        if (amount > .994f)
          dst[k] = 0xff000000 | col;
        else
          dst[k] = 0xff000000 | tint(dst[k], col, amount);
        depth[k] = z;
      }
    }
  }
};
// The first large tilted ellipse is the same groove seen at the needle.
// Narrow the focal length to resolve three orbits. They come back into
// phase below the droplet, as the grooves of a horizontal record.
RibbonPoint orbitPoint(const Scene &s, F q, int n, F delta = 0) {
  const F t = s.t;
  F a = (n - 1);
  F f = e(4.53 + .052 * n, 5.355 + .064 * n, t);
  F k = e(6.52 + .058 * n, 7.26 + .075 * n, t);
  F cf = cos(q), sf = sin(q);
  F lean = -.212 + .094 * sin(.93 * t) + .068 * a + .035 * sf;
  F swell = 1 + .039 * cos(q * 3 + t * 1.9) + .022 * sin(6 * q - t * 1.55);
  F R0 = (Q ? 684. : T ? 795. : 1396.) * (1.028 + .074 * a + .036 * sin(1.36 * t + a * .45)) *
         (1 + .21 * (1. - s.stamp));
  F front = 1 + .044 * sf;
  F xx = R0 * cf * front;
  F yy = (Q ? 396. : T ? 730. : 423.) * sf * (1 + .128 * a + .095 * cos(2 * q - t * 1.97 + a * .31)) * swell;
  F z0 = 314 * sf;
  F x0 = xx * cos(lean) - yy * sin(lean), y0 = yy * cos(lean) + xx * sin(lean);
  F rad = (s.radius + delta);
  F rot = a * (PI / 3) + .19 * (t - 5.75) + .042 * sin(t * 4.25);
  F slant = .364 + .022 * cos(2.2 * t) + .019 * a;
  F x1 = rad * (cf * cos(rot) - slant * sf * sin(rot));
  F y1 = rad * (cf * sin(rot) + slant * sf * cos(rot));
  F z1 = rad * sf * sqrt(1 - sq(slant)) + a * rad * .31;
  F orbit = sin(PI * f);
  F length = 1 + orbit * .23;
  // The rings land edge to edge under the Blood mark.
  F wave = .5 + .5 * sin((t - 7.32) * 3.46 - .7 * n);
  F widen = 1. + s.release * .46;
  F after = rad * (.635 + .203 * n + .039 * wave) * widen;
  F x2 = after * cf;
  F y2 = after * sf * (.179 + .009 * n) * (1. - s.release) + a * 3. * (1. - s.release);
  F z2 = after * sf;
  F x = mix(x0, mix(x1, x2, k), f);
  F y = mix(y0, mix(y1, y2, k), f);
  F z = mix(z0, mix(z1, z2, k), f);
  F lens = 1. / (1 - z * .000131);
  F sw = sin(PI * k);
  x += sw * (.047 * s.radius) * sin(2 * q + a);
  y += sw * s.radius * .038 * sin(3 * q + t * 2);
  F shift = (t - 3.045) * (1.19 + .155 * n) + q * 1.97 - .23 * n;
  F sheen = .75 + .3 * sin(shift) + .43 * g(cos(.75 * shift + a * .5) * 3.7) +
            .39 * g(sin(q * 1.5 + t) * 6.2);
  F back = ::s(.28, -.13, sf);
  sheen *= mix(.69 + .86 * .5 * (1. - back), .57 + .38 * wave, k);
  if (!n)
    sheen *= 1.09;
  F width = (1. + .088 * sin(q * 2. - t * 3.1)) * lens;
  return {float(s.px + x * lens * length), float(s.py + y * lens * length), float(z), float(sheen),
          float(width)};
}
void orbits(Draw &d, const Scene &s) {
  if (s.t < 3.073 || s.t >= 9.846)
    return;
  TrackBuffer ribbons(d);
  for (int n = 2; n >= 0; n--) {
    F f = e(4.53 + .052 * n, 5.355 + .064 * n, s.t);
    F k = e(6.52 + .058 * n, 7.26 + .075 * n, s.t);
    F start = 3.26 + .036 * n;
    F alpha = ::s(start, start + .232, s.t) * (1. - ::s(9.501, 9.839, s.t));
    if (alpha < .001)
      continue;
    F rad = mix(T ? 20 : 17, mix(12.1, 3.8, k), f);
    int count = int(mix(646, 321, f));
    auto prev = orbitPoint(s, 0, n);
    for (int j = 1; j <= count; j++) {
      F q = tau * j / count;
      auto b = orbitPoint(s, q, n);
      F clear = ::s(4.76, 5.14, s.t) * (T ? ::s(Q ? 599 : 974, Q ? 685 : 1142, b.y) : ::s(829, 944, b.x));
      ribbons.line(prev, b, rad, alpha * (1. - clear), n * .49, mix(8., mix(3.7, 1., k), f));
      prev = b;
    }
  }
}

// Brushed lacquer stays in shot as the view changes from macro to almost
// overhead. The reflections on the record move with the pickup.
void ground(Draw &d, const Scene &s) {
  F t = s.t;
  if (t < 3.06)
    return;
  const float f = s.fold, k = s.tight, r = s.rule;
  const float at = t;
  U *dst = (U *)CGBitmapContextGetData(d.c);
  float angle = -.323f + .026f * (at - 3.88f);
  float yaw = cosf(angle), pitch = sinf(angle);
  float rx = T ? 830 : 1358, ry = Q ? 475 : T ? 786 : 455;
  float center0 = s.px, center1 = s.py;
  const float transition = ::s(3.048, 3.556, t);
  if (s.rule > .001)
    blackPaper(d);
  for (int j = 0; j < H; j++) {
    float fy = (j + .5f) / H, y = j + .5f - center1;
    // The leading arc peels away from the record in a shallow S.
    if (fy < .95 - 1.66 * transition)
      continue;
    float sy = y / (T ? 1.17f : 1.f);
    for (int i = 0; i < W; i++) {
      int id = j * W + i;
      float fx = (i + .5f) / W, x = i + .5f - center0;
      float sx = x / (T ? .95f : 1.f);
      float lead = 1.116f - 1.462f * transition + .13f * (fx - .45f) +
                   .052f * sinf(fx * 4.7f + transition * 3.84f);
      float mid = fy - lead;
      if (mid < -.035f)
        continue;
      float close = peak(mid, .011, .047) * smooth(.97f, .72f, transition);
      float bx = (x * yaw + y * pitch) / rx, by = (-x * pitch + y * yaw) / ry;
      float rho = dist(bx, by);
      float raw = bx * .87f + by * .308f - .28f * cosf(at * 1.8f);
      float soft = .18f + bell(raw * 2.15f) + .4f * peak(raw, .46, .139);
      float wall = smooth(.466, .86, rho) * smooth(1.95, .90, rho);
      float band = (.58f + .24f * cosf((rho - .047f * bx) * 372.f - at * 3.76f) +
                    .18f * cosf(rho * 63.f + at * .59f));
      float v = (1. - f) * soft * wall * (.379f + .9f * band);
      float d0 = dist(sx, sy);
      float shelf = smooth(747, 268, d0);
      float around = (.5f + .5f * cosf(.44f * d0 - at * 3.49f)) * .55f;
      float reach = bell((sx - .36f * sy - 57.f * cosf(at * 2.f)) * .0039f);
      float amber = (1 - k) * f * (.38f + reach) * shelf * (1.f + around * .48f);
      float flare = shelf * (.066f + .48f * k + .33f * f) * (1.f - r);
      // A horizontal floor under the server. The ring travels out
      // across it, becoming the top hairline of the actual benchmark.
      float surf = 0, shine = 0;
      if (k > .001f) {
        float yz = sy + 12.f;
        float depth = yz / (.196f + .00032f * max(-222.f, yz));
        float rr = dist(sx, depth);
        float water = bell(rr / 586.f);
        float arc = (rr - 178.f) * .129f - at * 2.4f;
        float wav = .406f + .156f * cosf(arc) + .214f * cosf(arc * 2.13f);
        float stripe = bell((sx - 32.f * cosf(7 * at)) * .0043f);
        float ring = peak(rr, 1571.f * (at - 9.439f), 18.f);
        surf = water * (wav * (.38f + .79f * stripe) + 2.91f * ring) * k;
        shine = stripe * bell(yz / 76) * k * (.26f + wav * .71f);
      }
      float red = 54 * v + 38 * amber + 15 * flare + 52 * surf + 67 * shine;
      float silver = 16 * v + 6 * amber + 8 * surf + 18 * shine;
      float bg = 1.4f * shelf;
      U col = paint(15 + bg + red + close * 148, 10 + bg + silver * .55f + close * 43,
                    15 + bg + silver * .93f + close * 41);
      float opacity = smooth(-.018, .039, mid) * float(1 - r);
      dst[id] = 0xff000000 | (opacity > .999 ? col : tint(dst[id], col, opacity));
    }
  }
  if (transition < .998) {
    F z = ::s(3.052, 3.29, t);
    for (int n = 0; n < 15; n++) {
      for (int i = 0; i <= 160; i++) {
        F x = i / 160.;
        F y =
            1.116 - 1.462 * transition + .13 * (x - .45) + .052 * sin(x * 4.7 + transition * 3.84);
        y += .0028 * n + .037 * n / 15 * sin(x * tau + t);
        if (!i)
          d.begin(W * x, H * y);
        else
          d.to(W * x, H * y);
      }
      d.stroke(n ? blush : 0xffdab1, n ? 1.4 : 3.6,
               z * (1 - smooth(.8, .99, transition)) * (1. - n / 16.));
    }
  }
}
// A red glass bead sits where the lifted groove meets itself. Keep the
// circular lower arc and tangent sides from the Blood path in river/blood.svg.
inline float field(float x, float y, float k) {
  float xx = abs(x);
  // In mark units the body radius is 158. Its apex uses a radius of 20.
  float yy = y + (.5f * 450.5f - 292.5f) * k;
  float upper = (272.5f / 158.f) * 158.f * k;
  float reduction = (138.f / 272.5f);
  float dx = sqrtf(1 - reduction * reduction);
  float c0 = -xx * reduction - yy * dx;
  float t = amt(c0 / max(.0001f, upper * dx));
  float drop = 158.f - t * 138.f * k - dist(xx, yy + t * upper);
  return drop;
}
inline float sag(float x, float y, float shape) {
  float off = y - 67.25f * shape;
  float c = .506422f;
  float t = amt((-off - c * 158.f) / max(.001f, (272.5f - 138 * c) * shape));
  float body = 158.f - 138.f * t * shape;
  float yloc = off + 272.5f * t * shape;
  float width2 = body * body - yloc * yloc;
  float n = max(0.f, width2 - x * x);
  float round = sqrtf(n / (158.f * 158.f));
  return round * (.91f + .11f * shape) + .058f * bell((y + 38.f) / 143.f) * bell(x / 103.f);
}
void glass(Draw &d, const Scene &s) {
  if (s.t < 4.90 || s.t >= 9.64)
    return;
  float open = ::s(4.92, 5.27, s.t);
  float k = e(6.76, 7.354, s.t);
  float up = 1 - .19f * peak(s.t, 6.74, .108f);
  // The pendant keeps its volume on the way down. Its lower tangent
  // reaches the surface first, then the contact patch expands outward.
  float size = (54.f + 90 * k + 1.11f * s.beat) * open * up / 158.f;
  if (Q) size *= .801f;
  if (size < .006f)
    return;
  float flight = u(9.082, 9.468, s.t);
  float land = e(9.464, 9.673, s.t);
  float stretch =
      1 + .07f * peak(s.t, 7.269, .093) - .036f * peak(s.t, 7.452, .126) + .129f * flight * flight;
  float sx = size * (1 + land * .372f) / sqrtf(stretch);
  float sy = size * stretch * (1 - .425f * land);
  if (sy < .012f)
    return;
  float px = s.tx, py = s.ty - 9 * sin((s.t - 7.23) * 3.14159) * k;
  if (s.t >= 9.082) {
    float start = (Q ? 255 : T ? 575 : 433) - 9 * sin((s.t - 7.23) * 3.14159);
    py = mix(start, s.datum - sy * 225.25 + 380. * size * land, flight * flight);
  }
  float ca = sin(s.t * 2.55) * .148;
  float halo = peak(s.t, 7.23, .23);
  d.haze(px, py + 57 * size, 335 * size, 415 * size, 0xeb1035, .41 + .16 * halo);
  d.haze(px - 92 * size, py - 109 * size, 231 * size, 189 * size, 0xe83b18, .24);
  U *dst = (U *)CGBitmapContextGetData(d.c);
  int y0 = max(0, int(py - 230.f * sy) - 1), y1 = min(H - 1, int(py + 231 * sy) + 2);
  for (int j = y0; j <= y1; j++) {
    if (land > 0 && j > s.datum + 8)
      break;
    float y = (j + .5f - py) / sy;
    for (int i = max(0, int(px - sx * 160 - 1)); i < min(W, int(px + sx * 161 + 2)); i++) {
      float x = (i + .5f - px) / sx;
      // The drop runs below the curved meniscus. A narrow highlight on the
      // intersection carries its color into the outgoing wave.
      float water = s.datum - j + 6.f - 13.f * sqr(x / 158.f);
      float depth = field(x, y, k);
      float a = amt(.5f + depth * min(sx, sy));
      if (land > 0)
        a *= smooth(-.55f, 3.f, water);
      if (!a)
        continue;
      float h = sag(x, y, k);
      float nx = (sag(x - 1.42, y, k) - sag(x + 1.42, y, k)) * 55.f;
      float ny = (sag(x, y - 1.42, k) - sag(x, y + 1.42, k)) * 55.f;
      float len = 1 / sqrtf(nx * nx + ny * ny + 1.f);
      nx *= len;
      ny *= len;
      float nz = len;
      float rim = 1 - h;
      float fresnel = sqr(rim);
      float left = -nx * .91f - ny * .415f;
      float bounce = (nx * .38f + ny * .92f);
      float strip = peak(nx - .29f * ny, -.64f + ca, .153f) * smooth(.11f, -.26f, ny);
      float bright = peak(nx - .26f * ny, -.682f + ca, .045f) * peak(ny, -.38, .32);
      float fracture = peak(ny - .19f * nx, -.862, .024f) * peak(nx, .06, .384);
      float right = peak(nx + .19f * ny, .894, .039) * peak(ny, .01, .50);
      float glow = peak(bounce, .75, .18) * peak(nx, .13, .67);
      float arc = peak(bounce, .89, .05) * (.5f + .5f * nx);
      float high = strip * 118 + bright * 91 + fracture * 91 + right * 131;
      float hue = peak(y - .24f * x, 82.f + ca * 212.f, 108.f);
      float accent = peak(depth, 4.4f, 1.58f) * (1.04f - fabsf(nx + ny) * .24f);
      float spec = high + accent * 117.f + 67 * arc +
                   64 * peak(ny + .26 * nx, .76, .047) * peak(nx, .21, .32);
      spec += land * 163.f * peak(water, 5, 13);
      float value = 87 + 91 * h + 36 * left + 87 * glow + 57 * hue + fresnel * 67;
      float eye = peak(left, .51, .32) * peak(nz, .81, .25f);
      U color = paint(value + spec + 65 * eye,
                      7 + spec * .84f + 41 * glow + 15 * hue + 12 * eye + 14 * fresnel,
                      26 + spec * .76f + 11 * glow + 36 * hue + 33 * eye + 38 * fresnel);
      int at = j * W + i;
      dst[at] = 0xff000000 | tint(dst[at], color, a);
    }
  }
}

// Move the type on the same axis as the record. Each line travels under
// a mask so the next phrase takes its place while the camera keeps moving.
struct WordParts {
  vector<Path> paths;
  WordParts() {
    auto src = readAll("../src/glyphs.js");
    auto p = src.find("wordD=\"") + 7;
    string outline = src.substr(p, src.find('"', p) - p);
    for (int j = 0; j < 6; j++) {
      auto cut = j == 5 ? string::npos : outline.find('M', 1);
      paths.push_back(svg(outline.substr(0, cut)));
      if (cut != string::npos)
        outline = outline.substr(cut);
    }
  }
};
void imprint(Draw &d, const Scene &s) {
  F t = s.t;
  if (t < 3.235 || t > 5.36)
    return;
  F u = e(3.29, 3.95, t);
  const F exit = e(4.57, 5.14, t);
  const F z = 1.04 - .028 * ::s(3.61, 4.98, t);
  const F wordW = (T ? 567. : 763.) * z;
  const F cx = W * .5, cy = H * .5 + (T ? 59. : 36.);
  F start = mix(cx - .545 * wordW, s.tx, e(4.642, 5.073, t));
  F pos = mix(cy + (1 - u) * 85, s.ty, e(4.642, 5.095, t));
  F width = .298 * wordW * (1 - s.fold) + 88 * s.fold;
  F clip = ride(3.36, 4.18, t);
  F magnify = 1 + .23 * (1. - u);
  F a = 1 - ::s(4.87, 5.16, t);
  // The mark enlarges and rolls over, leaving the centre of the atom.
  if (a > .001) {
    d.save();
    d.move(start, pos);
    d.turn((1. - u) * -.27 + .21 * s.fold);
    d.scale(magnify);
    d.mark(0, 0, width, blush, ::s(3.282, 3.608, t) * a);
    d.restore();
  }
  F line = cy - wordW * .241 - 35;
  F roll = ride(3.224, 3.854, t);
  if (roll > 0 && exit < .999) {
    d.save();
    d.move(cx, line);
    d.clip(-490, -80, 980, 160);
    d.txt("Introducing", 0, 116 * (1. - roll) - 134 * exit, T ? 67. : 65., 0xffdfd8,
          ::s(3.25, 3.58, t), 1, -.038);
    d.restore();
  }
  if (clip > .0001 && exit < .99999) {
    F w0 = cx - .306 * wordW;
    d.save();
    d.move(w0, cy);
    d.clip(-7, -wordW * .22, wordW + 21, wordW * .438);
    static const WordParts glyphs;
    CGRect box = CGPathGetPathBoundingBox(word);
    F scale = wordW / box.size.width;
    for (int j = 0; j < 6; j++) {
      F q = j / 5.;
      F out = e(4.59 + .104 * q, 5.018 + .104 * q, t);
      F in = ride(3.293 + .238 * q, 3.84 + .238 * q, t);
      if (in < .001 || out >= .99999)
        continue;
      d.save();
      d.move(0, wordW * .418 * ((1 - in) - out));
      d.scale(scale);
      d.move(-box.origin.x, -CGRectGetMidY(box));
      d.path(glyphs.paths[j]);
      d.fill(porcelain);
      d.restore();
    }
    d.restore();
  }
  F time = ::s(3.276, 3.915, t) * (1 - ::s(3.95, 4.395, t));
  if (time > .001) {
    F x = mix(start - .31 * wordW, cx + .97 * wordW, ::s(3.27, 4.05, t));
    F y = cy + wordW * .157;
    d.haze(x, y, 142, 54, 0xff632c, .39 * time);
    d.haze(x, y, 54, 9, 0xffcd8b, .35 * time);
  }
}
// Each word is a single outline. The italic angle is drawn out by the
// motion of the incoming groove, then held throughout the reading time.
void roll(Draw &d, string text, F x, F y, F size, F limit, F at, F off, F t, U ink, F skew = 0.,
          int face = 0, F track = -.063, F align = 0., F scale = 1.) {
  F in = ride(at, at + .656, t), out = e(off, off + .422, t);
  if (in <= .001 || out >= .999)
    return;
  F w = d.measure(text, size, face, track);
  F width = min(w, limit);
  F left = x - width * align;
  d.save();
  d.move(left, y);
  d.clip(-.3 * size, -.542 * size, width + size * .66, size * 1.115);
  d.move((1 - in) * 77 - out * 29, ((1 - in) - out) * size * 1.18);
  F alpha = ::s(at, at + .214, t) * (1. - ::s(off + .09, off + .341, t));
  F slant = skew + skew * (1 - in) * .94;
  CGContextConcatCTM(d.c, CGAffineTransformMake(1, 0, -slant, 1, 0, 0));
  d.scale(scale);
  d.typepath(text, 0, 0, size, face, track, 0, limit);
  d.fill(ink, alpha);
  d.restore();
}
void type(Draw &d, const Scene &s) {
  F t = s.t;
  imprint(d, s);
  if (t < 4.68)
    return;
  F x = T ? d.x : 928., align = T ? .5 : 0.;
  const F vol = .993 + .014 * ::s(5.09, 6.94, t);
  const F top = Q ? 713. : T ? 1148. : 436., line = Q ? 150. : T ? 155. : 169.;
  F a = T ? 145 : 167;
  F prefix = d.measure("The", a, 1, -.068);
  F key = d.measure("fastest", a, 0, -.067);
  F pad = .238 * a;
  F xx = x - (prefix + key + pad) * align;
  d.save();
  d.pivot(x, top, vol);
  roll(d, "The", xx, top, a, prefix, 4.736, 6.533, t, porcelain, 0., 1, -.068);
  roll(d, "fastest", xx + prefix + pad, top, a, key, 4.806, 6.593, t, blush, .176, 0, -.067);
  roll(d, "React framework.", x, top + line, T ? 113. : 115., T ? 901 : 868, 4.944, 6.667, t,
       porcelain, 0., 1, -.058, align);
  d.restore();
  F lead = Q ? 626. : T ? 1072. : 338.;
  F advance = Q ? 109. : T ? 123. : 121.;
  F em = Q ? 94. : 105.;
  F blood = Q ? 191. : T ? 214. : 221.;
  roll(d, "A native server", x, lead, em, T ? 918. : 875., 6.772, 9.125, t, porcelain, 0., 1, -.052,
       align);
  roll(d, "written in", x, lead + advance, em, T ? 906. : 873., 6.89, 9.198, t, porcelain, 0., 1,
       -.052, align);
  roll(d, "Blood.", x - 3, lead + advance + (Q ? 169. : T ? 191. : 184.), blood, 864, 7.034, 9.27, t, blush,
       0., 0, -.059, align);
}
void rule(Draw &d, const Scene &s) {
  if (s.t < 9.462)
    return;
  F t = s.t, y = ruleHeight(t - 4.);
  F l = T ? 104 : 196, r = W - l;
  F head = ::s(9.462, 9.977, t);
  F centre = mix(s.tx, d.x, s.rule);
  F v = 1. - s.rule;
  F pulse = g((t - 9.552) / .095);
  F x0 = mix(centre, l, head), x1 = mix(centre, r, head);
  if (t < 10.4) {
    F depth = ::s(9.46, 9.537, t) * (1 - ::s(9.757, 10.31, t));
    d.haze(centre, y, 574, 176, 0xff2416, pulse * .45);
    d.haze(centre, y, 336, 125, 0xf83c14, pulse * .54);
    for (int n = 0; n < 3; n++) {
      F p = u(9.463 + .044 * n, 10.28 + .038 * n, t);
      F r = 1. - pow(1. - p, 1.36);
      F width = (T ? 761. : 1366.) * r;
      F height = width * (T ? .26 : .176);
      F strength = depth * (1. - p) * (1. - n * .212);
      for (int side : {-1, 1}) {
        for (int i = 0; i <= 164; i++) {
          F a = i * PI / 164.;
          F xx = s.tx + width * cos(a);
          F yy = s.datum + height * sin(a) * side * (1 + .076 * cos(a * 3 - r * 15));
          if (!i)
            d.begin(xx, yy);
          else
            d.to(xx, yy);
        }
        d.stroke(n ? blush : 0xffb195, (n ? 2.07 : 4.01) * (1 - .6 * p),
                 strength * (side == 1 ? .77 : .46));
      }
      if (n < 2)
        for (int side : {-1, 1})
          d.haze(s.tx + side * width, s.datum, 75, 27, blush, .47 * strength);
    }
    d.haze(centre, y, 226, 7, 0xffceb2, pulse * .9);
    d.haze(centre, y, 28, 26, 0xffedd5, pulse * .91);
  }
  for (int j = 2; j >= 0; j--) {
    F amount = j ? v * .74 : 1.;
    if (amount < .001)
      continue;
    for (int i = 0; i <= 142; i++) {
      F q = i / 142.;
      F x = mix(x0, x1, q);
      F offset = x - centre;
      F wave = sin(offset * .019 - (t - 9.41) * 18 + j * .17);
      F amp = 46 * g((abs(offset) - 188 - 1359 * (t - 9.55)) / 210.);
      F displacement = (wave * amp + sin(.011 * offset + j) * 12. + 21 * j) * v;
      if (i == 0)
        d.begin(x, y + displacement);
      else
        d.to(x, y + displacement);
    }
    d.stroke(j ? blush : tint(blush, 0xffdfc4, .64 * v), j ? 1.33 + 2 * v : 2.54 + 4.9 * v,
             amount * ::s(9.479, 9.565, t));
  }
}
void shot(Draw &d, F seconds) {
  Scene s(seconds);
  if (seconds < 3.539)
    physical(d, s);
  ground(d, s);
  orbits(d, s);
  glass(d, s);
  type(d, s);
  rule(d, s);
}
} // namespace take
