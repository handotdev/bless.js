#pragma once
// Cut the real favicon contours into the pickup. Positive distances run
// toward the floor of the cut. Store the field once for both lobes.
namespace deck {
struct Die {
  static constexpr int N = 768, width = 640;
  vector<float> field;
  Die() : field(N * N) {
    Pixels coverage;
    {
      Draw stencil(coverage, 0, N, N);
      stencil.mark(N * .5, N * .5, width, 0xffffff);
    }
    vector<int> nearest(N * N, -1);
    auto inside = [&](int i) { return coverage[i] >> 31; };
    for (int j = 1; j < N - 1; j++)
      for (int i = 1; i < N - 1; i++) {
        int k = j * N + i;
        if (inside(k) != inside(k - 1) || inside(k) != inside(k + 1) ||
            inside(k) != inside(k - N) || inside(k) != inside(k + N))
          nearest[k] = k;
      }
    for (int dir : {1, -1, 1, -1}) {
      for (int v = 1; v < N - 1; v++) {
        int j = dir == 1 ? v : N - 1 - v;
        for (int u = 1; u < N - 1; u++) {
          int i = dir == 1 ? u : N - 1 - u, k = j * N + i;
          auto metric = [&](int id) {
            if (id < 0)
              return 4 * N * N;
            int x = i - id % N, y = j - id / N;
            return x * x + y * y;
          };
          int best = nearest[k], dist = metric(best);
          for (int off : {1, N - 1, N, N + 1}) {
            int q = nearest[k - dir * off], dd = metric(q);
            if (dd < dist) {
              best = q;
              dist = dd;
            }
          }
          nearest[k] = best;
        }
      }
    }
    for (int k = 0; k < N * N; k++) {
      int p = nearest[k];
      float v = p < 0 ? 100 : hypot(float(k % N - p % N), float(k / N - p / N)) + .5;
      field[k] = (inside(k) ? v : -v) / width;
    }
    for (int pass = 0; pass < 5; pass++) {
      auto prev = field;
      for (int j = 1; j < N - 1; j++)
        for (int i = 1; i < N - 1; i++) {
          int k = i + j * N;
          field[k] =
              .25f * prev[k] + .125f * (prev[k + 1] + prev[k - 1] + prev[k + N] + prev[k - N]) +
              .0625f * (prev[k + N - 1] + prev[k + N + 1] + prev[k - N + 1] + prev[k - N - 1]);
        }
    }
  }
  float at(float x, float y) const {
    x = x * width + N * .5f - .5f;
    y = y * width + N * .5f - .5f;
    int i = int(x), j = int(y), k = i + j * N;
    if (i < 1 || j < 1 || i >= N - 2 || j >= N - 2)
      return -.1f;
    return mix(mix(field[k], field[k + 1], x - i), mix(field[k + N], field[k + N + 1], x - i),
               y - j);
  }
};

// Deboss the cartridge material. Read the lacquer under each pixel so
// neither the colour nor the brushing changes at the boundary of the cut.
void engrave(Pixels &pixels, const Lens &lens) {
  static const Die die;
  const F t = lens.t;
  auto b = lens.stamp();
  const F w = lens.sign;
  if (b.y < -.71 * w || b.x > W + .71 * w)
    return;
  F p = s(-1.02, -.35, t);
  F si = sin(lens.turn);
  F sweep = .856 - 1.05 * s(-.48, .90, t) - .48 * s(.77, 1.37, t) + .17 * si;
  F theta = mix(0., .13 * si, p);
  F sw = (1 + .054 * p - .4 * si * si) * w, sh = w * (1 + .036 * p);
  for (int j = max(0, int(b.y - .61 * w)); j < min(H, int(b.y + .61 * w + 1)); j++) {
    for (int i = max(0, int(b.x - .61 * w)); i < min(W, int(b.x + .61 * w + 1)); i++) {
      F x = (i + .5 - b.x) / sw, y = (j + .5 - b.y) / sh - theta * x;
      float z = die.at(x, y);
      if (z < -.026)
        continue;
      U original = pixels[j * W + i];
      F gx = die.at(x + .008, y) - die.at(x - .008, y);
      F gy = die.at(x, y + .008) - die.at(x, y - .008);
      F mag = hypot(gx, gy) + 1e-7;
      F nx = gx / mag, ny = gy / mag;
      F key = nx * (-.47 + .28 * si) + ny * (-.86);
      // A shallow recess in the red finish, without a filled inlay.
      // Cast the lip into the floor along the projected light vector.
      F shadow = 1 - s(-.005, .024, die.at(x - .022 + .006 * si, y - .034));
      F light = g((x - .28 * y - sweep) / .168);
      F floor = (.742 + .073 * light + .037 * si - .024 * y) * (1. - .46 * shadow);
      F occ = .43 * g((z - .038) / .012);
      F side = sat(.44 + .65 * key + .02 * si);
      F fillet = s(-.010, -.002, z) * (1. - s(.001, .009, z));
      F bevel = s(-.003, .005, z) * (1. - s(.021, .040, z));
      F cut = s(.023, .043, z);
      auto enamel = [&](F scale, F spec) {
        F r = F((original >> 16) & 255), g = F((original >> 8) & 255), b = F(original & 255);
        return rgb(14 + (r - 14) * scale + spec, g * scale + spec * .43,
                   b * (.44 + .56 * scale) + spec * .41);
      };
      F buff = g((key - .91) / .174);
      U rim = enamel(1. - .11 * key, 6 * (1 - key));
      U wall = enamel(.20 + .98 * side, (18 + 39 * light) * buff + 7 * side);
      U inner = enamel(floor * (1. - occ), 1.8 * light);
      U color = tint(original, rim, fillet);
      color = tint(color, wall, bevel);
      color = tint(color, inner, cut);
      pixels[j * W + i] = 0xff000000 | color;
    }
  }
}
} // namespace deck
