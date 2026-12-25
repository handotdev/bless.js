#pragma once
#include <condition_variable>
#include <mutex>

// Both renderers write top-down BGRA frames on stdout. Hold one frame per
// worker and deliver them in presentation order, even on expensive shots.
using Pixels = std::vector<uint32_t>;
template <class Render, class Still>
int sequence(int argc, char **argv, int first, int stop, int workers, Render render, Still still) {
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
  if (auto jobs = getenv("JOBS"))
    workers = std::clamp(atoi(jobs), 1, 10);
  std::atomic<size_t> next{0};
  size_t done = 0;
  std::mutex mutex;
  std::condition_variable cv;
  auto worker = [&]() {
    Pixels pixels;
    for (;;) {
      auto slot = next++;
      if (slot >= frames.size())
        break;
      int n = frames[slot];
      render(pixels, n);
      if (!movie) {
        still(pixels, n);
        continue;
      }
      std::unique_lock lock(mutex);
      cv.wait(lock, [&]() { return done == slot; });
      if (fwrite(pixels.data(), sizeof(uint32_t), pixels.size(), stdout) != pixels.size())
        std::exit(2);
      ++done;
      lock.unlock();
      cv.notify_all();
    }
  };
  std::vector<std::thread> pool;
  for (int i = 0; i < workers; i++)
    pool.emplace_back(worker);
  for (auto &thread : pool)
    thread.join();
  return fflush(stdout) == 0 ? 0 : 2;
}
