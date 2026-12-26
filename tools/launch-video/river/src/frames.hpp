#pragma once
// Submit each exposure in sequence. All CoreGraphics state for a movie
// stays on the same thread. The system encoder runs separately.
using Pixels = std::vector<uint32_t>;
template <class Render, class Still>
int sequence(int argc, char **argv, int first, int stop, Render render, Still still) {
  const bool movie = std::string(argv[2]) == "movie";
  std::vector<int> frames;
  if (movie) {
    for (int n = first; n < stop; n++)
      frames.push_back(n);
  } else {
    for (int i = 2; i < argc; i++) {
      char *end;
      auto frame = strtol(argv[i], &end, 10);
      if (end == argv[i] || *end || frame < first || frame >= stop) {
        std::cerr << "Expected a frame from " << first << " through " << stop - 1 << "\n";
        return 2;
      }
      if (std::find(frames.begin(), frames.end(), frame) == frames.end())
        frames.push_back(frame);
    }
  }
  Pixels pixels;
  for (int n : frames) {
    render(pixels, n);
    if (movie) {
      if (fwrite(pixels.data(), sizeof(uint32_t), pixels.size(), stdout) != pixels.size())
        return 2;
    } else
      still(pixels, n);
  }
  return fflush(stdout) == 0 ? 0 : 2;
}
