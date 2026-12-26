#pragma once
// The master is shot clockwise, from above the front lip of the deck.
// World units are millimetres. X runs across the plinth. Z is height.
namespace pressing {
struct V3 {
  float x, y, z;
  V3 operator+(V3 b) const { return {x + b.x, y + b.y, z + b.z}; }
  V3 operator-(V3 b) const { return {x - b.x, y - b.y, z - b.z}; }
  V3 operator*(float a) const { return {x * a, y * a, z * a}; }
  float dot(V3 b) const { return x * b.x + y * b.y + z * b.z; }
};
constexpr float markY = -23.55f, markW = 18.25f;
constexpr float R = 149.6f, spindleR = 3.55f;
inline float sqr(float a) { return a * a; }
inline float bell(float x) { return expf(-x * x); }
inline float dist(float x, float y) { return sqrtf(x * x + y * y); }
inline float peak(float x, float t, float d) { return bell((x - t) / d); }
inline float amt(float v) { return min(1.f, max(0.f, v)); }
inline float smooth(float a, float b, float v) {
  float p = amt((v - a) / (b - a));
  return p * p * (3.f - 2.f * p);
}
inline U paint(float r, float g, float b) { return rgb(int(r + .5f), int(g + .5f), int(b + .5f)); }
inline U add(U c, float a, float b, float d) {
  return paint(((c >> 16) & 255) + a, ((c >> 8) & 255) + b, (c & 255) + d);
}
inline U light(U c, float k, float a = 0.f, float b = 0.f, float d = 0.f) {
  return paint(((c >> 16) & 255) * k + a, ((c >> 8) & 255) * k + b, (c & 255) * k + d);
}

// Printed once, sampled in the moving surface coordinates. The little
// river in the ink is the same one on the finished Runout jacket.
struct Paper {
  static constexpr int N = 1536;
  Pixels tex;
  Paper() {
    Draw d(tex, 0, N, N);
    d.move(N / 2, N / 2);
    d.scale(N / 102.);
    d.linear(-39, -35, 36, 41, {{0, 0xf95131}, {.37, 0xc41131}, {.77, 0x8b0923}, {1, 0x4e0a1a}});
    d.haze(-23, 26, 48, 30, 0xf94c2c, .56);
    U foil = 0xffddac;
    for (int n = 0; n < 72; n++) {
      F a = n / 71.;
      for (int k = 0; k <= 108; k++) {
        F x = -51 + k * 102. / 108.;
        F y = 9.5 + a * 30.0 + sin(.074 * x + a * 2.4) * 5.8 + sin(x * .104 - 1.50 * a) * 1.34 +
              sin(a * 5. - x * .159) * 1.29;
        F river = mix(4., -28., a) + 15. * sin(5.2 * a + .9);
        y += 3.8 * sin(.12 * x + a * 12.) * g((x - river) / 11.);
        if (!k)
          d.begin(x, y);
        else
          d.to(x, y);
      }
      d.stroke(n % 2 ? 0x50061c : 0xffb471, n % 2 ? .16 : .12, (1. - a) * .55);
    }
    d.haze(0, -19, 29, 34, 0xde1622, .34);
    d.circle(0, 0, 46.9);
    d.stroke(foil, .24, .68);
    d.circle(0, 0, 45.81);
    d.stroke(foil, .13, .51);
    d.circle(0, 0, 10.54);
    d.stroke(foil, .139, .48);
    // Real letterforms set along the arc of the label.
    auto arc = [&](string line, F y, F step, F size, int sign) {
      for (int j = 0; j < int(line.size()); j++) {
        if (line[j] == ' ')
          continue;
        d.save();
        d.turn(sign * (j - (line.size() - 1) * .5) * step);
        d.mono(string(1, line[j]), 0, y, size, foil, .94);
        d.restore();
      }
    };
    arc("RUNOUT RECORDS", -40.68, .078, 3.5, 1);
    arc("RR-001    STEREO", 40.7, .0595, 2.73, -1);
    d.mono("SIDE", -30.9, -3.9, 2.85, foil);
    d.txt("A", -30.9, 2.23, 7.85, foil);
    d.mono("RPM", 30.9, -3.9, 2.85, foil);
    d.txt("33", 28.64, 2.14, 6.22, foil);
    d.txt("1", 34.04, .94, 2.7, foil);
    d.txt("3", 35.18, 3.55, 2.7, foil);
    d.line(33.45, 3.93, 35.74, .55, foil, .26);
    d.dot(0, 0, 6.2, 0xa00b23);
    d.mark(0, markY, markW, foil);
  }
  U get(float x, float y) const {
    x = x * (N / 102.f) + N * .5f - .5f;
    y = y * (N / 102.f) + N * .5f - .5f;
    int i = int(x), j = int(y), k = j * N + i;
    if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1)
      return 0x99102a;
    return tint(tint(tex[k], tex[k + 1], x - i), tint(tex[k + N], tex[k + N + 1], x - i), y - j);
  }
};
struct Lens {
  float t, ca, sa, fx, zoom, focal, cx, cy, theta, co, si, spin, drop, ride, advance;
  V3 origin, forward, vertical, center, right, down, norm, aim;
  float chord;
  Lens(F at) : t(at) {
    const F emerge = e(-.546, -.02, t);
    const F settle = s(-.218, .905, t);
    const F translation = glide(-.199, .836, t);
    const F dock = e(.785, 1.008, t);
    const F align = e(.41, .865, t);
    const F climb = e(1.095, 2.049, t);
    const F fly = s(1.071, 2.023, t);
    advance = climb;
    drop = dock;
    ride = emerge;
    // The rim levels before the hole clears the top of the pin. The
    // centre only drops the last 16 mm once both axes coincide.
    F hover = 1. - translation;
    F x0 = (Q ? -120. : T ? -87. : -212.) * hover, y0 = (Q ? -139. : T ? -193. : -50.) * hover;
    F z0 = mix(79, 18.42, s(-.225, .863, t)) + 1.74 - 16.7 * dock - 1.72 * dock;
    z0 += .39 * g((t - 1.025) / .024);
    center = {(float)x0, (float)y0, (float)z0};
    float a = (-.091f + .022f * translation) * emerge * (1 - align);
    float b = .100f * emerge * (1 - align);
    right = {cosf(b), sinf(a) * sinf(b), -cosf(a) * sinf(b)};
    down = {0, cosf(a), sinf(a)};
    norm = {sinf(b), -sinf(a) * cosf(b), cosf(a) * cosf(b)};
    // Constant acceleration to 33 1/3 rpm over 420 ms.
    F elapsed = max(0., at - 1.026);
    spin = tau / 1.8 * (elapsed < .420 ? sq(elapsed) / .84 : elapsed - .21);
    theta = -.317 * emerge + .087 * settle + spin;
    co = cosf(theta);
    si = sinf(theta);
    float pitch = PI * .5 - (T ? .50 : .66) * emerge - .125 * settle - .53 * fly;
    ca = cosf(pitch);
    sa = sinf(pitch);
    forward = {0, -ca, -sa};
    vertical = {0, sa, -ca};
    F markSize = .298 * (T ? 342 : 300);
    float initial = markSize / markW;
    zoom = mix(initial, Q ? 4.12 : T ? 4.91 : 5.46, emerge) + (Q ? -.34f : T ? -1.05f : -.25f) * settle;
    zoom *= 1. + (T ? 2.37 : 2.45) * pow(climb, 1.91);
    fx = mix(2480, T ? 2010. : 2310., emerge) + fly * 288;
    focal = fx / zoom;
    // A short truck left reveals the bare platter. Then the camera
    // rides the label all the way to the outer groove and arm.
    aim = center + V3{float(141 * climb), float(8 * sin(PI * fly)), 0};
    origin = aim - forward * focal;
    chord = (center - origin).dot(norm);
    cx = mix(W * .5 - (T ? 342. : 300.) * .545, W * (T ? .273 : .154), emerge);
    cy = mix(signatureY() - initial * markY, H * (Q ? .263 : T ? .203 : .284), emerge);
    cx = mix(cx, W * (T ? .456 : .476), settle);
    cy = mix(cy, H * (T ? .485 : .504), settle);
    cx = mix(cx, W * (T ? .315 : .403), fly);
    cy = mix(cy, H * (Q ? .625 : T ? .528 : .664), fly);
  }
  Pt project(V3 p) const {
    auto v = p - origin;
    F z = fx / v.dot(forward);
    return {cx + v.x * z, cy + v.dot(vertical) * z};
  }
  Pt stamp() const { return project(center + right * (-si * markY) + down * (co * markY)); }
};

// A cold, brushed-metal top and a narrow amber practical on the left.
// The three bright strips in the pin, platter wall and headshell agree.
inline U polished(float x, float /* y */, float r, float exposure, float grain = 0) {
  float side = x / r;
  float left = peak(side, -.62f, .13f) + .64f * peak(side, -.28f, .05f);
  float area = .36f * peak(side, .39f, .44f) + .44f * peak(side, .84f, .09f) +
               .36f * peak(side, -.94f, .11f);
  float key = 190 * left + 196 * area + grain;
  float gather = peak(side, -.32f, .31f) * 93.f;
  return paint((44 + key + gather) * exposure, (33 + key * .93f + gather * .29f) * exposure,
               (40 + key * .91f + gather * .125f) * exposure);
}
inline U table(const Lens &l, V3 p, V3 dir, float pixel, int id) {
  float x = p.x, y = p.y, r = dist(x, y), ir = 1.f / max(.005f, r);
  float noise = (rnd(id) - .5) * 6.f;
  float back = smooth(-174, -65, y);
  float lamp = peak(x, -162, 20) * peak(y, 69, 53);
  float ac = peak(x, 195, 94) * peak(y, 86, 85);
  float aa = pixel * .68f;
  // The shadow on the mat shortens as the record drops.
  float h = l.center.z;
  float gap = dist(x - l.center.x - .215f * h, y - l.center.y - .118f * h) - R;
  float shadow = smooth(.85f * h + aa, -.65f * h - aa, gap);
  float occlusion = 1 - shadow * (.91f - .0045f * h);
  if (r < 149.98f) {
    float glow = peak(x, -54, 108) * peak(y, -97, 120);
    float groove = cosf(r * 4.974f);
    float arc = peak(x * ir, -.44f, .31f);
    float rim = peak(r, 144.5f, .23f) * 16.f;
    float v = 16 + glow * 21.f + arc * 11 + noise + 2.3f * groove + rim;
    float high = 7 * smooth(.25f, .42f, cosf(r * .7215f));
    float band = 1 - .36f * smooth(.69, 1, cosf(r * .72f));
    float finalv = (v + high) * band;
    U c = paint(finalv * 1.24f, finalv * .94f, finalv * 1.057f);
    if (r < 51.f) {
      float slope = x * ir, y0 = y * ir;
      float phase = (slope - .31f * y0), thread = cosf(r * 9.58f);
      float light0 =
          52 + 91 * bell(phase * 2.1f) + 69 * peak(phase, .71f, .178f) + 12 * thread + noise;
      light0 += 75 * peak(r, 43.82f, .18f) + 58 * peak(r, 18, .18f) - 26 * peak(r, 43, .33f);
      if (r > 45.65f)
        light0 *= .54f;
      if (r > 46.45f)
        light0 = 14 + 78 * peak(r, 46.7, .16) + 32 * peak(r, 49.7, .22);
      if (r < 12.5f)
        light0 *= .5f + .36f * peak(r, 11.33, .22);
      light0 *=
          1 - .55f * smooth(4.7, 1.3, abs(y - 1.54f)) * smooth(3.f, 6.f, x) * smooth(17, 4, x);
      c = paint(1.07f * light0 + .34f * lamp, light0 * .89f, light0 * .84f);
    }
    return light(c, .077f + .923f * occlusion);
  }
  if (r < 158.6f) {
    float q = peak((x - .23f * y) * ir, .05, .37), gl = peak((x - .24f * y) * ir, -.16, .042);
    U first = polished(x, y, r, 1, noise);
    float v = 35 * q + 52 * gl + 21 * cosf(r * 10.f);
    float edge = peak(r, 150.63f, .12f) * 190 + peak(r, 157.82, .29) * 86;
    U c = light(first, (.77f + .23f * back) * (.28f + .72f * occlusion), v + edge, v * .6 + edge,
                v * .5 + edge * .91);
    if (r > 151.2f && r < 152.35f)
      c = light(c, .11f);
    if (r > 152.45f && r < 153.15f)
      c = add(c, 69, 9, 11);
    return c;
  }
  // Intersect the cylindrical edge at the front of the turntable.
  if (abs(x) < 158.6f && y > 0) {
    F q = 158.6;
    float A = sqr(dir.x) + sqr(dir.y), B = x * dir.x + y * dir.y;
    float D = B * B - A * (r * r - q * q);
    if (D > 0 && B < 0) {
      float k = (r * r - q * q) / (-B + sqrtf(D));
      float depth = -k * dir.z;
      if (depth < 20.5f) {
        float u = x + dir.x * k, v = y + dir.y * k;
        U c = polished(u, v, 158.6f, .76f, noise + 9 * cosf(depth * 7.6f));
        float line = peak(depth, 1.01, .225) * 114 + peak(depth, 17.83, .51) * 115;
        if (depth > 3.f && depth < 16.48f) {
          float arc = atan2f(v, u) - l.spin;
          int n = int((depth - 3) / 3.36f);
          float xx = (arc + (n % 2) * .013f) * (n == 2 ? 38.1972f : 43.9268f);
          float z = (xx - floorf(xx + .5f)) * 3.45f;
          float h = depth - 4.62f - n * 3.36f;
          float distance = dist(z, h);
          float point = smooth(1.29f, .76f, distance);
          float strobe = peak(u, -101, 31);
          c = light(c, .19f + point * (.61f - .178f * h), 6.f + point * (21 + strobe * 196),
                    2.f + point * (12 + strobe * 37), 6.f + point * (14 + strobe * 11));
        }
        return add(c, line, line * .81, line * .72);
      }
    }
  }
  V3 q = p + dir * (-25.f / dir.z);
  float v = dist(q.x, q.y);
  float contact = smooth(162.85, 182.0, v);
  float wash = bell((q.x + 106) * .011f) * bell((q.y + 77) * .009f);
  float hLine = sin(q.y * 5.734f) + .76f * cosf(q.y * 9.93f);
  if (q.x > 164 && q.x < 193 && q.y > 58 && q.y < 147) {
    float edge = fabsf(q.x - 179.4f);
    float glow = peak(q.y, 69, 2.19f) * peak(q.x, 179.4, 7);
    if (edge < 4.35f && abs(q.y - 69) < .89f)
      return 0xffddb2;
    if (glow > .03f)
      return paint(42 + glow * 220, 17 + glow * 57, 26 + glow * 22);
    if (q.y > 78 && q.y < 144) {
      if (edge < 1.25)
        return 0x090709;
      float n = (q.y - 81) / 4;
      if (n >= 0 && n <= 15.01 && edge > 3 && edge < (int(n + .5) % 5 == 0 ? 10 : 6.2) &&
          fabsf(n - roundf(n)) < .057f)
        return 0xa08b86;
    }
  }
  float a = contact * (13 + wash * 24 + noise + hLine + 18 * ac) + 7;
  float rim = peak(v, 162.5, .32f) * 27;
  float ruby = 33 * lamp + 14 * wash + 18 * ac;
  return paint(a + rim + ruby, a * .78 + rim * .46f, a * .918 + rim * .55f);
}
inline U disc(const Lens &l, const Paper &paper, V3 p, float r, float pixel, int id) {
  float u = p.x, v = p.y, ir = 1.f / max(.001f, r);
  float tx = l.co * u + l.si * v, ty = -l.si * u + l.co * v;
  float nx = u * ir, ny = v * ir;
  float grain = (rnd(id) - .5) * 4.4f;
  // A moving softbox and a small red practical reflected in circular grooves.
  float tilt = .175f * cosf(l.spin + .3f) + .067f * l.ride - .32f * l.drop + .25f * l.advance;
  float gl = nx * .88f + ny * .45f + tilt * ny;
  float path = ny - .115f * nx + .26f * l.advance - .18f * (1.f - l.ride);
  float hot = peak(path, -.049, .157);
  float white = peak(gl, .033, .19f);
  float secondary = peak(gl, -.19, .018) * .26f + peak(gl, .10, .049) * .31f;
  float pool = peak(gl, 0.f, .408f);
  float key = peak(.273f * nx + ny, .052f, .054f);
  float shape = peak(r, .0, 127);
  float r0 = r + .0069f * sinf(.49f * tx - .15f * ty);
  if (r < 49.9f) {
    U ink = paper.get(tx, ty);
    float a = peak(r, 49.63f, .19f);
    float shadow = smooth(11, 3.6, r) * (.31f + .38f * nx) + .20f * peak(r, 47.94, .52);
    float emboss = peak(r, 10.04, .19) - peak(r, 9.58, .28) + .36f * peak(r, 48.26, .22);
    float spec = peak(u - .28f * v, -35 + 24 * l.ride + 33 * l.drop, .0f + 28.f);
    float lit = .994f - .18f * nx - .065f * ny + .14f * spec - .19f * l.advance;
    // The mark and the type use translucent foil, which takes the key
    // before the light has reached the diffuse red paper underneath.
    float foil = amt((((ink >> 8) & 255) - 90.f) / 101.f);
    float sparkle = foil * peak(u - .24f * v, 14.f - l.ride * 28.f + l.drop * 35.f, 5.75f);
    float variation =
        grain + 8.4f * (rnd((int)(2048 + tx * 18) * 761 + (int)(ty * 18 + 938)) - .5f);
    float specular = variation + 8.f * spec + emboss * 34 * ny + 39 * sparkle;
    return light(ink, (lit - shadow - .49f * a) * (1 - .11f * foil) + .045f * foil,
                 specular + 9 * spec, specular + 7 * foil, specular + 9 * foil + 27 * sparkle);
  }
  float grooveR = r0 - .224f * l.spin / (float)tau;
  float phase = (float)tau * grooveR;
  float grainLine =
      .33f * cosf(phase * 2.98f) * smooth(.279f, .093f, pixel) + .26f * cosf(phase * 1.314f);
  float side = cosf(phase * .095f + cosf(r * .331f)) * .066f + .036f * cosf(phase * .285f);
  float etched = 1.f + grainLine + side + .08f * (rnd(int(r0 * 2.28f) * 43) - .5f);
  float ridge = peak(r, 61.35, .28) + peak(r, 79.64, .32) + peak(r, 107.86, .45) +
                peak(r, 126.87, .31) + peak(r, 145.2, .63);
  float track = smooth(59.5, 62.5, r) * smooth(145.5f, 144.8f, r) * (1.f - ridge * .72f);
  float base = 11.f + grain + 2.5f * ny + 4.f * shape + 2.5f * track;
  float groove = (.44f + .56f * track) * etched;
  float metallic = (54 * white + 46 * secondary + 17 * pool + 29 * key) * groove;
  float red = (34 * pool + 116 * hot + 47 * key) * groove;
  float line2 = peak(r, 50.57f, .19f) + peak(r, 51.14f, .17f) + peak(r, 148.28f, .19f);
  float scratch = peak(r0 - atan2f(ty, tx) * .63f, 56.f, .118f);
  float specular = 25 * line2 + 15.f * ridge * pool + 28 * scratch;
  float edge = peak(r, 149.05, .24f) * (.45f + .51f * ny + .45f * white);
  float sheen = base + specular + edge * 205;
  float spark = rnd(int(2315 + tx * 4) * 37267 + int(ty * 4 + 935));
  sheen += spark > .99976f ? 46.f * spark : 0;
  return paint(sheen + metallic * 1.07f + red + 13 * ridge * hot,
               sheen * .8f + metallic * .97f + red * .22f,
               sheen * 1.17f + metallic * .998f + red * .204f);
}

inline U pin(V3 p, V3 dir, U bg, float z) {
  if (fabsf(p.x) > 12 || fabsf(p.y) > 56 || z > 16.2f)
    return bg;
  float z0 = 11.33f;
  auto x = p + dir * (z0 / dir.z);
  float A = sqr(dir.x) + sqr(dir.y), B = dir.x * x.x + dir.y * x.y,
        C = sqr(x.x) + sqr(x.y) - sqr(spindleR);
  if (C < 0.f) {
    float r = dist(x.x, x.y), a = peak(x.x - .21f * x.y, -.55, .94f);
    float edge = peak(r, 3.17, .135f) * (1.f + .22f * x.x);
    float val = 124 + 60 * a + 80 * edge + 12 * cosf(r * 10.f);
    if (r > 3.34f)
      return polished(x.x, x.y, r, 1.1f);
    return paint(val * 1.19f, val * 1.07f, val);
  }
  if (A < .0001f || B >= 0)
    return bg;
  float D = B * B - A * C;
  if (D < 0)
    return bg;
  float w = C / (-B + sqrtf(D));
  auto q = x + dir * w;
  if (q.z < z - .088f)
    return bg;
  U metal = polished(q.x, q.y, spindleR, 1.22f, 7 * cosf(q.z * 7.1f));
  float rim = peak(q.z, 10.63, .33f);
  float base = peak(q.z, z + .23, .25f);
  return light(metal, (1 - .68f * peak(q.z, z, 4.f)), 90 * rim + 62 * base, 85 * rim + 14 * base,
               80 * rim + 13 * base);
}
// Cast through the hole as well as the top surface. The pin occludes
// the moving paper only after the record has dropped below its chamfer.
void plate(Draw &d, const Lens &l) {
  static const Paper artwork;
  U *dst = (U *)CGBitmapContextGetData(d.c);
  V3 eye = l.origin - l.center;
  float io = -eye.dot(l.norm);
  for (int j = 0; j < H; j++) {
    float y = (j + .5f - l.cy) / l.fx;
    V3 ray = l.forward + l.vertical * y;
    if (ray.z >= -.013f) {
      fill(dst + j * W, dst + (j + 1) * W, 0xff0c090f);
      continue;
    }
    float mat = -l.origin.z / ray.z;
    V3 p = l.origin + ray * mat;
    float scale = abs(mat / l.fx);
    for (int i = 0; i < W; i++) {
      int id = j * W + i;
      ray.x = (i + .5f - l.cx) / l.fx;
      p.x = l.origin.x + ray.x * mat;
      float rp = io / l.norm.dot(ray);
      V3 q = eye + ray * rp;
      V3 local{q.dot(l.right), q.dot(l.down), 0};
      float r = dist(local.x, local.y);
      float pixel = rp / l.fx;
      float ht = l.center.z + q.z;
      U rgb = 0;
      bool hit = r > 3.68f && r < R;
      if (hit) {
        rgb = disc(l, artwork, local, r, pixel, id);
        if (r < 4.13f)
          rgb = light(rgb, .61f);
      } else {
        rgb = table(l, p, ray, scale, id);
        if (r >= R && r < R + 7) {
          V3 low = q - ray * (1.62f / l.norm.dot(ray));
          float r2 = dist(low.dot(l.right), low.dot(l.down));
          if (r2 < R) {
            float p0 = (r - R) / max(.0001f, r - r2);
            rgb = light(polished(local.x, local.y, r, .30f), .33f + .2f * peak(p0, .25f, .19f),
                        9 + 50 * peak(p0, .12f, .128f), 4 + 22 * peak(p0, .12f, .118f),
                        9 + 8 * peak(p0, .12f, .098f));
          }
        }
        if (r < R && ht > 14)
          rgb = light(rgb, .31f);
      }
      rgb = pin(p, ray, rgb, hit ? ht : 0.f);
      dst[id] = 0xff000000 | rgb;
    }
  }
}
void arm(Draw &d, const Lens &l) {
  // A pivoted tube with a short angled headshell. Its stylus sweeps
  // onto the run-in band once the record is turning.
  float a = .240f * (1 - e(1.042, 1.934, l.t));
  const float ox = 202, oy = -169;
  auto pos = [&](float x, float y, float z) -> Pt {
    x += 141 - ox;
    y += .0f - oy;
    return l.project({ox + x * cosf(a) + y * sinf(a), oy + y * cosf(a) - x * sinf(a), z});
  };
  auto p = pos(0, 0, 4.84f), back = pos(15, -6, 16);
  float mm = l.zoom;
  auto joint = [&](float x, float y, float z, float radius) {
    Pt q = pos(x, y, z);
    d.dot(q.x, q.y, radius * mm, 0x2f1821);
    d.dot(q.x - .55 * mm, q.y - 1.41 * mm, (radius - .73) * mm, 0xc68568);
    d.dot(q.x - .43 * mm, q.y - 1.24 * mm, (radius - 1.17) * mm, 0x25151c);
  };
  Pt base = l.project({ox, oy, 22});
  if (p.x > W + 110 && base.x > W + 110)
    return;
  d.save();
  d.save();
  d.move(base.x, base.y);
  d.scale(1, l.sa);
  d.save();
  d.circle(0, 0, mm * 25);
  d.mask();
  d.linear(-mm * 20, -mm * 7, mm * 22, mm * 9,
           {{0, 0x291820},
            {.19, 0x7b5140},
            {.34, 0x342022},
            {.53, 0x140d14},
            {.8, 0x3b2930},
            {1, 0x140b0e}});
  d.restore();
  d.dot(0, 0, mm * 15, 0x100911);
  d.dot(0, 0, mm * 11.6, 0x483038);
  d.dot(0, 0, mm * 9, 0x221219);
  for (float w : {24.f, 21.f, 15.f, 13.f, 7.f}) {
    d.circle(0, 0, w * mm);
    d.stroke(0xffbe99, mm * .47, .64);
  }
  d.restore();
  d.save();
  d.move(back.x, back.y + 19.f * mm * l.ca);
  d.haze(0, 0, 16.f * mm, 8.6f * mm, 0x020105, .82);
  d.haze(-5.f * mm, -3.f * mm, 15.f * mm, 4.4f * mm, 0xfc2415, .24 * s(1.34, 1.89, l.t));
  d.haze(-11.f * mm, -3.f * mm, 3.f * mm, 2.4f * mm, 0xfc4c26, .31 * s(1.34, 1.89, l.t));
  d.restore();
  d.save();
  castShadow(d, 4.1 * mm, .65, mm * 1.5, mm * 6);
  deck::link(d, pos(10, -4, 18), pos(37, -29, 20), 4.3 * mm, 0x643025);
  deck::link(d, pos(37, -29, 20), base, 4.12 * mm, 0x754136);
  d.restore();
  joint(37, -29, 20, 5.32);
  Pt pivot = pos(37, -29, 20);
  d.save();
  d.move(pivot.x, pivot.y);
  d.scale(mm);
  d.turn(.8);
  d.circle(0, 0, 3.3);
  d.stroke(0x77524c, .32);
  d.dot(0, 0, 2.4, 0x382126);
  d.line(-1.84, 0, 1.84, 0, 0x0b0406, .715);
  d.line(-1.74, .45, 1.74, .45, 0xa87056, .119);
  d.restore();
  deck::link(d, pos(22, -15, 20), pos(29, -22, 20), 5.33 * mm, 0x421e1e);
  // Red enamel, black top plate, two small slotted screws.
  deck::link(d, pos(.02, 0, 5.26), pos(6.1, 0, 8.7), .402 * mm, 0x74172a);
  deck::facet(d, {p, pos(-.34, 0, 5.49), pos(.32, 0, 5.54)}, 0xffca91);
  Pt A = pos(-3.16, 1.7, 10.5), B = pos(-1.28, 1.7, 9), C = pos(20, 1.7, 9), D = pos(20, 1.7, 14),
     E = pos(-3.48, 1.7, 14);
  d.save();
  d.begin(A.x, A.y);
  for (auto pt : {B, C, D, E})
    d.to(pt.x, pt.y);
  d.close();
  d.mask();
  d.linear(A.x, A.y, C.x, C.y, {{0, 0xff6743}, {.17, 0xd52022}, {.48, 0x891120}, {1, 0x420d1a}});
  d.line(E.x, E.y, A.x, A.y, 0xffde9b, 2);
  d.line(B.x, B.y, C.x, C.y, 0xff9c7c, 3);
  auto imprint = pos(.74, 1.7, 11.29);
  d.save();
  d.move(imprint.x, imprint.y);
  d.scale(1, l.ca);
  d.mark(.02 * mm, .098 * mm, mm * 1.618, 0xff7656, .82);
  d.mark(0, 0, mm * 1.61, 0x6a0617, .77);
  d.mark(.02 * mm, .022 * mm, mm * 1.49, 0xad1422, .69);
  d.restore();
  d.restore();
  Pt a0 = pos(-3.5, 2.45, 13.61), a1 = pos(22, 2.45, 13.82), a2 = pos(22, 2.45, 18),
     a3 = pos(-3.54, 2.45, 18);
  deck::facet(d, {a0, a1, a2, a3}, 0x21151c);
  d.line(a0.x, a0.y, a1.x, a1.y, 0xc07d58, mm * .225, .85);
  for (int j = 0; j < 6; j++) {
    Pt b0 = pos(-3.5, 2.45, 14.01 + j * .42), b1 = pos(22, 2.45, 14.21 + j * .42);
    d.line(b0.x, b0.y, b1.x, b1.y, j % 2 ? 0x0b070c : 0x5a2831, mm * .091, .76);
  }
  auto cap0 = pos(-3.54, -7.7, 18), cap1 = pos(16, -7.7, 18), cap2 = pos(22, -2.7, 18);
  d.save();
  d.begin(a3.x, a3.y);
  for (auto pt : {a2, cap2, cap1, cap0})
    d.to(pt.x, pt.y);
  d.close();
  d.mask();
  d.linear(a3.x, a3.y, cap2.x, cap2.y,
           {{0, 0x592830}, {.23, 0x361821}, {.59, 0x210e17}, {.86, 0x43212b}, {1, 0x25171d}});
  for (int n = 0; n < 5; n++) {
    auto a = pos(4, -6 + n * 1.6f, 18), b = pos(14, -6 + n * 1.6f, 18);
    d.line(a.x, a.y, b.x, b.y, 0x0c080d, 1.1f * l.sa * mm);
    d.line(a.x, a.y + 2, b.x, b.y + 2, 0xf8764e, .11 * mm, .28);
  }
  d.restore();
  d.line(a3.x, a3.y, cap0.x, cap0.y, 0xff9572, 1.94);
  d.line(cap0.x, cap0.y, cap1.x, cap1.y, 0xcc6f55, 1.15);
  for (int j : {0, 1}) {
    auto q = pos(.3, .13 - j * 5., 18.2f);
    d.save();
    d.move(q.x, q.y);
    d.scale(mm, mm * l.sa);
    d.turn(.69 - j * .44);
    d.dot(0, 0, 1.5, 0x140e13);
    d.dot(0, 0, 1.17, 0xd1a995);
    d.dot(0, 0, .96, 0x6a4841);
    d.line(-1, 0, 1, 0, 0x190713, .36);
    d.restore();
  }
  d.haze(A.x, A.y, mm * 8, mm * 5, 0xff400f, .27);
  d.restore();
}
// Use the groove plane as the focal plane. As we move in on the
// pickup the counterweight and the far edge leave the depth of field.
void rack(Draw &d, const Lens &l) {
  float move = e(1.33, 1.99, l.t), tight = s(-.59, .33, l.t);
  float slope = .0031f * tight + .048f * move;
  if (slope < .0008)
    return;
  float cy = l.cy - l.zoom * 4.9f * l.ca;
  float dial = T ? 1.85f : 1.29f;
  U *dst = (U *)CGBitmapContextGetData(d.c);
  Pixels tmp(W * H);
  // Two box pairs approximate the near and far circles of confusion.
  for (int pass = 0; pass < 2; pass++) {
    for (int j = 0; j < H; j++) {
      float focus = abs(cy - j) / dial;
      int rad = min(23, max(0, int((focus - 47) * slope)));
      U *out = tmp.data() + W * j, *in = dst + W * j;
      if (!rad) {
        copy(in, in + W, out);
        continue;
      }
      int r = 0, g = 0, b = 0;
      auto inc = [&](U v, int z) {
        r += z * ((v >> 16) & 255);
        g += z * ((v >> 8) & 255);
        b += z * (v & 255);
      };
      for (int a = -rad; a <= rad; a++)
        inc(in[max(0, a)], 1);
      for (int i = 0; i < W; i++) {
        int n = 1 + 2 * rad;
        out[i] = 0xff000000 | paint(r / float(n), g / float(n), b / float(n));
        inc(in[max(0, i - rad)], -1);
        inc(in[min(W - 1, i + rad + 1)], 1);
      }
    }
    vector<array<int, 3>> sum(W, {0, 0, 0});
    int lo = 0, hi = 0;
    auto addRow = [&](int j, int z) {
      auto p = tmp.data() + clamp(j, 0, H - 1) * W;
      for (int i = 0; i < W; i++) {
        sum[i][0] += z * ((p[i] >> 16) & 255);
        sum[i][1] += z * ((p[i] >> 8) & 255);
        sum[i][2] += z * (p[i] & 255);
      }
    };
    for (int j = 0; j < H; j++) {
      float focus = abs(cy - j) / dial;
      int rad = min(23, max(0, int((focus - 47) * slope)));
      while (lo > j - rad)
        addRow(--lo, 1);
      while (hi <= j + rad)
        addRow(hi++, 1);
      while (lo < j - rad)
        addRow(lo++, -1);
      while (hi > j + rad + 1)
        addRow(--hi, -1);
      float k = 1.f / (1 + 2 * rad);
      for (int i = 0; i < W; i++)
        dst[j * W + i] = 0xff000000 | paint(sum[i][0] * k, sum[i][1] * k, sum[i][2] * k);
    }
  }
}
void loadRecord(Draw &d, F at) {
  Lens l(at);
  plate(d, l);
  auto led = l.project({179.4, 69, -25});
  d.haze(led.x, led.y, 28 * l.zoom, 15 * l.zoom, 0xff3617, .4);
  d.haze(led.x, led.y, 13 * l.zoom, 4 * l.zoom, 0xf6490b, .61);
  F m = e(1.40, 1.99, at);
  d.haze(W * .174, H * .419, 625, 327, 0xde340e, .52 * m);
  d.haze(W * .173, H * .449, 425, 193, 0xff8237, .3 * m);
  for (int j = 0; j < 6; j++) {
    float x = 84 + rnd(j * 283 + 1) * 620, y = H * .458 - rnd(j + 29) * 173;
    float r = 19 + 39 * rnd(j + 561);
    d.dot(x, y, r, 0xffbd74, .24 * m);
  }
  arm(d, l);
  rack(d, l);
  auto p = l.project({0, 0, 11.23});
  F start = g((at - .978) / .082);
  d.haze(p.x, p.y, 67, 31, 0xff8347, .53 * start);
  d.haze(p.x, p.y, 184, 2.1, 0xffecd0, .51 * start);
  d.haze(p.x, p.y, 187, 113, 0xff5a28, .195 * start);
}
} // namespace pressing
