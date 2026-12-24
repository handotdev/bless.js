"""Independent Linux x64 release client. No network except its own loopback children."""
import argparse
import concurrent.futures
import contextlib
import datetime
import gzip
import hashlib
import http.client
import json
import os
import pathlib
import re
import selectors
import signal
import sqlite3
import statistics
import subprocess
import sys
import tempfile
import time

BASE = pathlib.Path(__file__).resolve().parent
ENV = {"LANG": "C.UTF-8", "PATH": "/absent"}
CLOCK = time.monotonic
SLUGS = ("blue-hour", "after-rain", "soft-focus", "melt-index")
REPORT = {"schema": 2, "passed": False, "nativeVerified": False}


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def check(ok, message):
    if not ok:
        raise RuntimeError(message)


def sha(path):
    with path.open("rb") as file:
        digest = hashlib.sha256()
        for block in iter(lambda: file.read(1 << 20), b""):
            digest.update(block)
        return digest.hexdigest()


def preflight(native):
    check(sys.version_info >= (3, 9), "Python 3.9 or newer is required")
    machine = os.uname()
    REPORT["system"] = {"kernel": machine.release, "arch": machine.machine,
                        "python": sys.version.split()[0], "sqlite": sqlite3.sqlite_version}
    check(machine.sysname == "Linux" and machine.machine == "x86_64",
          "Linux x86_64 required. An ARM machine cannot qualify this build")
    cpu = pathlib.Path("/proc/cpuinfo").read_text().lower()
    mappings = pathlib.Path("/proc/self/maps").read_text().lower()
    markers = [word for word in ("virtualapple", "rosetta", "qemu", "fex-emu", "aarch64", "armv8")
               if word in cpu or word in mappings]
    REPORT["system"]["translationMarkers"] = markers
    REPORT["system"]["glibc"] = os.confstr("CS_GNU_LIBC_VERSION")
    if native:
        check(not markers, "Translation detected. Use --rehearse only on this machine")
        check("vendor_id" in cpu and "cpu family" in cpu, "Cannot confirm x86 CPU identity")
    release = json.loads((BASE / "release.json").read_text())
    REPORT["inventory"] = sha(BASE / "SHA256SUMS")
    REPORT["release"] = release["version"]
    REPORT["manifest"] = release["manifest"]
    REPORT["host"] = release["host"]
    check(release["target"] == "linux-x64", "Wrong target in release.json")
    check(sorted(release["apps"]) == ["faults", "portable", "record-shop", "stress"], "Incomplete kit")
    REPORT["apps"] = {}
    for name, item in release["apps"].items():
        exe = BASE / "bin" / name
        check(not exe.is_symlink() and exe.is_file() and exe.stat().st_size == item["bytes"],
              "Unexpected executable " + name)
        check(sha(exe) == item["sha256"], "Executable hash mismatch")
        with exe.open("rb") as f:
            head = f.read(20)
        check(head[:6] == b"\x7fELF\x02\x01" and head[18:] == b"\x3e\x00", "ELF architecture mismatch")
        raw = subprocess.check_output([str(exe), "--inspect"], env=ENV, timeout=30)
        info = json.loads(raw)
        check(info["version"] == release["version"] and info["target"] == "linux-x64"
              and info["name"] == name and info["framework"] == "Vessel", "Inspection mismatch")
        REPORT["apps"][name] = item["sha256"]


@contextlib.contextmanager
def serve(name, folder, workers, log=False, crash=False):
    env = dict(ENV)
    if name == "record-shop":
        env["VESSEL_SHOP_DB"] = str(folder / "shop.sqlite")
    if log:
        env["VESSEL_LOG_FILE"] = str(folder / "events")
    with tempfile.TemporaryFile() as errors:
        child = subprocess.Popen([str(BASE / "bin" / name), "--port", "0", "--workers", str(workers)],
                                 cwd=folder, env=env, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.PIPE, stderr=errors)
        try:
            with selectors.DefaultSelector() as watch:
                watch.register(child.stdout, selectors.EVENT_READ)
                check(watch.select(20), "Startup timeout for " + name)
            ready = re.fullmatch(rb"READY ([0-9]+)\r?\n", child.stdout.readline(80))
            check(ready is not None, "Listener failed to start for " + name)
            yield int(ready[1]), child.pid
            check(child.poll() is None, "Unexpected runtime exit")
            if crash:
                child.kill()
            else:
                child.terminate()
            check(child.wait(timeout=8) == (-signal.SIGKILL if crash else 0), "Shutdown failed")
            errors.seek(0)
            check(b"PRIVATE_" not in errors.read(), "Sensitive diagnostic")
        finally:
            if child.poll() is None:
                child.kill()
                child.wait(timeout=8)
            child.stdout.close()


def get(port, path, *, cookie=None, save=None, saved=True, code=200, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
    fields = dict(headers or {})
    if cookie:
        fields["Cookie"] = cookie
    try:
        if save is None:
            conn.request("GET", path, headers=fields)
        else:
            fields["Content-Type"] = "application/json"
            conn.request("POST", path, json.dumps({"slug": save, "saved": saved}), fields)
        response = conn.getresponse()
        data = response.read()
        check(response.status == code, "HTTP %d, expected %d for %s" % (response.status, code, path))
        check(re.fullmatch(r"[1-9][0-9]{0,19}", response.getheader("X-Vessel-Request-Id", "")),
              "Missing correlation ID")
        check(b"PRIVATE_" not in data, "Diagnostic details in response")
        return response, data
    finally:
        conn.close()


def transport(folder):
    with serve("stress", folder, 4, log=True) as (port, _):
        check(json.loads(get(port, "/health")[1])["ok"], "Health check failed")
        r, body = get(port, "/banner.txt", headers={"Accept-Encoding": "gzip"})
        check(r.getheader("Content-Encoding") == "gzip" and len(gzip.decompress(body)) > 1024,
              "Compressed asset failed")
        get(port, "/health?empty", code=204)
        r, _ = get(port, "/health?throw", code=500)
        error_id = r.getheader("X-Vessel-Request-Id")
        _, stream = get(port, "/health?stream=kit")
        check(len(stream) == 384 * 65536, "Truncated stream")
        check(all(stream[i * 65536:(i + 1) * 65536] == bytes([i % 251]) * 65536 for i in range(384)),
              "Stream content mismatch")
        get(port, "/health")
    rows = [json.loads(row) for row in (folder / "events").read_text().splitlines()]
    http = [r["id"] for r in rows if r["event"] == "http"]
    check(len(set(http)) == len(http) == 6, "Inconsistent delivery diagnostics")
    check(any(r["id"] == error_id and r["event"] == "error" and r["phase"] == "api"
              for r in rows), "Missing correlated error")
    with serve("portable", folder, 4) as (port, _):
        check(b"<h1>Blue Hour</h1>" in get(port, "/")[1], "SSR failed")
        ids = set()
        for _ in range(32):
            data = json.loads(get(port, "/api/catalog")[1])
            check(data["decoded"] == "Vessel · 雪 🎧" and data["cookie"] == "Été" and
                  data["format"] == "audio/mpeg" and data["bytes"] == 1536, "Package output mismatch")
            ids.add(data["id"])
        check(len(ids) == 32, "Unexpected duplicate package ID")
    with serve("faults", folder, 1) as (port, _):
        get(port, "/test?case=write")
        for test in ("orphan", "cross", "later", "micro", "thrown", "headers", "first"):
            get(port, "/test?case=" + test, code=500)
            check(json.loads(get(port, "/test")[1]) == {"active": False, "changes": [{"marker": "ok"}]},
                  "A failed transaction changed durable state")
        get(port, "/invalid", code=500)
        get(port, "/test?case=deadline", code=504)
        get(port, "/test")
    REPORT["transport"] = {"streamBytes": len(stream), "packageIds": len(ids), "events": len(rows),
                           "faults": 9, "healthyAfterDeadline": True}


def visitor(port, number):
    slug = SLUGS[number % len(SLUGS)]
    response, raw = get(port, "/api/records", save=slug)
    cookie = response.getheader("Set-Cookie", "").split(";")[0]
    check(re.fullmatch(r"runout=[0-9a-f]{48}", cookie), "Missing private session")
    check(json.loads(raw)["picks"] == [slug], "Incorrect saved record")
    return cookie, slug


def read(port, user):
    cookie, slug = user
    response, raw = get(port, "/api/records", cookie=cookie)
    check("no-store" in response.getheader("Cache-Control", ""), "Missing private cache control")
    check(json.loads(raw)["picks"] == [slug], "Private session failed")


def update(port, user):
    cookie, slug = user
    other = SLUGS[(SLUGS.index(slug)+1) % len(SLUGS)]
    for saved, expected in ((True, [other, slug]), (False, [slug])):
        response, raw = get(port, "/api/records", cookie=cookie, save=other, saved=saved)
        check(not response.getheader("Set-Cookie") and "no-store" in response.getheader("Cache-Control", ""),
              "Unexpected session change or cache policy")
        check(json.loads(raw)["picks"] == expected, "Incorrect update")


def contention(port, user, folder):
    with contextlib.closing(sqlite3.connect(str(folder / "shop.sqlite"))) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            start = CLOCK()
            response, _ = get(port, "/api/records", cookie=user[0], save=SLUGS[1], code=503)
            elapsed = round(CLOCK()-start, 3)
            check(1.2 <= elapsed < 4 and response.getheader("Retry-After") == "1", "Lock wait outside budget")
            check(not response.getheader("Set-Cookie") and "no-store" in response.getheader("Cache-Control", ""),
                  "Unexpected session after write refusal")
        finally:
            db.rollback()
    read(port, user)
    update(port, user)
    return elapsed


def verify_db(folder):
    with contextlib.closing(sqlite3.connect((folder / "shop.sqlite").as_uri() + "?mode=ro", uri=True)) as db:
        check(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "Database integrity")
        check(not db.execute("PRAGMA foreign_key_check").fetchall(), "Database foreign keys")
        for table in ("sessions", "picks"):
            check(db.execute("SELECT count(*) FROM " + table).fetchone()[0] == 32, "Unexpected row count")


def cold(folder, pool, rounds):
    for i in range(rounds):
        crash = i % 10 == 0
        with tempfile.TemporaryDirectory(dir=folder) as d:
            work = pathlib.Path(d)
            with serve("record-shop", work, 8, crash=crash) as (a, _):
                with serve("record-shop", work, 8) as (b, _):
                    def save(n):
                        return visitor(a if n % 2 else b, n)
                    users = list(pool.map(save, range(32)))
                    check(len({u[0] for u in users}) == 32, "Session collision")
                    for port in (a, b):
                        list(pool.map(lambda user: read(port, user), users))
            with serve("record-shop", work, 8) as (port, _):
                list(pool.map(lambda user: read(port, user), users))
            verify_db(work)
        REPORT["cold"] = {"rounds": i+1, "saves": (i+1)*32, "reads": (i+1)*96,
                          "forcedRestarts": 1+i//10}
        if i % 10 == 9:
            print("Verified", i+1, "rollouts", file=sys.stderr, flush=True)


def soak(work, pool, workers, seconds):
    result = {"workers": workers, "seconds": 0, "checked": 0, "writes": 0, "memoryMiB": [], "fds": []}
    REPORT["soaks"].append(result)
    with serve("record-shop", work, workers) as (port, pid):
        users = list(pool.map(lambda n: visitor(port, n), range(32)))
        result["busySeconds"] = contention(port, users[0], work)
        start = CLOCK()
        sample = start
        def hit(n):
            role = (n+batch) % 8
            if role == 0:
                check(b"Blue Hour" in get(port, "/records/blue-hour")[1], "SSR page content")
            elif role == 1:
                check(json.loads(get(port, "/api/records")[1])["picks"] == [], "Anonymous session")
            elif role == 2:
                update(port, users[n])
            else:
                read(port, users[n])
        batch = 0
        while CLOCK() < start + seconds:
            before = CLOCK()
            list(pool.map(hit, range(32)))
            batch += 1
            result["checked"] += 36
            result["writes"] += 8
            result["seconds"] = round(CLOCK() - start, 2)
            if CLOCK() >= sample:
                status = pathlib.Path("/proc/%d/status" % pid).read_text()
                rss = int(re.search(r"VmRSS:\s+(\d+) kB", status)[1])
                result["memoryMiB"].append(round(rss/1024, 2))
                result["fds"].append(len(os.listdir("/proc/%d/fd" % pid)))
                print("workers", workers, "elapsed", result["seconds"], "checked", result["checked"],
                      file=sys.stderr, flush=True)
                sample += 60
            time.sleep(max(0, 0.25 - (CLOCK() - before)))
        result["seconds"] = round(CLOCK() - start, 2)
    with serve("record-shop", work, workers) as (port, _):
        list(pool.map(lambda user: read(port, user), users))
    verify_db(work)
    rss, fds = result["memoryMiB"], result["fds"]
    check(min(rss) > 0 and max(rss) < 512 and min(fds) > 0 and max(fds) < 1024, "Resource limit exceeded")
    if seconds >= 1800:
        check(result["checked"] >= 70000, "Insufficient verified requests for endurance coverage")
        check(len(rss) >= 30, "Incomplete sampling")
        check(statistics.median(rss[-5:])-statistics.median(rss[5:10]) <= 64, "Sustained RSS growth")
        check(statistics.median(fds[-5:])-statistics.median(fds[5:10]) <= 16, "Sustained descriptor growth")
    result["restartReads"] = 32
    result["passed"] = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--confirm-native-x64", action="store_true",
                      help="I verified this is native x86-64 Linux, without CPU translation")
    mode.add_argument("--rehearse", action="store_true", help="short test, never certifies native coverage")
    mode.add_argument("--preflight", action="store_true", help="verify inventory and ABI only")
    args = parser.parse_args()
    native = args.confirm_native_x64
    REPORT.update(started=now(), mode="native" if native else "rehearsal" if args.rehearse else "preflight",
                  nativeAttested=native, soaks=[])
    try:
        preflight(native)
        if not args.preflight:
            with tempfile.TemporaryDirectory(prefix="vessel-x64-") as d:
                folder = pathlib.Path(d)
                transport(folder)
                with concurrent.futures.ThreadPoolExecutor(max_workers=32) as pool:
                    cold(folder, pool, 100 if native else 2)
                    for workers in (1, 8):
                        work = folder / str(workers)
                        work.mkdir()
                        soak(work, pool, workers, 1830 if native else 4)
        REPORT.update(passed=True, nativeVerified=native)
        return 0
    except (Exception, KeyboardInterrupt) as error:
        REPORT["error"] = str(error) if isinstance(error, RuntimeError) else type(error).__name__
        print("Verification failed.", REPORT["error"], file=sys.stderr)
        return 1
    finally:
        REPORT["ended"] = now()
        print(json.dumps(REPORT, sort_keys=True))


if __name__ == "__main__":
    sys.exit(main())
