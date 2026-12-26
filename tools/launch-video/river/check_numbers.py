"""Check the measurements in the film against the recorded alpha.15 reports."""
import json
import statistics
import subprocess
from pathlib import Path

base = Path(__file__).resolve().parent
revision = "89d9756741734cba85b96462ac49da073f3c0ea5"


def report(name):
    # The live site can move to a new benchmark after the film ships.
    ref = f"{revision}:examples/docs/public/{name}.json"
    try:
        return json.loads(subprocess.check_output(["git", "show", ref], cwd=base))
    except subprocess.CalledProcessError:
        raise SystemExit(f"Missing benchmark history. Run git fetch origin {revision} and retry.") from None


catalog = report("benchmarks")
sheet = {entry["key"]: entry for entry in catalog["metrics"]}
linux = next(x for x in catalog["studies"] if x["key"] == "linux" and x["clients"] == 32)
assert (linux["rounds"], linux["samples"], linux["clients"]) == (12, 10000, 32)
series = {entry["id"]: entry for entry in linux["series"]}
assert catalog["frameworks"]["vessel"]["version"] == linux["vesselVersion"] == "0.2.0-alpha.15"
assert catalog["frameworks"]["next"]["version"] == "16.5.3"
assert sum(a < b for a, b in zip(series["vessel"]["median"], series["next"]["median"])) == 12


def measured(key, name):
    return next(row["value"] for row in sheet[key]["values"] if row["id"] == name)


def pair(key):
    return [measured(key, framework) for framework in ("vessel", "next")]


for k, raw in [("latency", "median"), ("cpu", "cpu"), ("memory", "rss")]:
    for framework in ("vessel", "next"):
        values = series[framework][raw]
        assert len(values) == linux["rounds"]
        assert abs(statistics.median(values) - measured(k, framework)) < .000011

vessel, nxt = pair("latency")
reduction = 100 * (1 - vessel / nxt)
assert (vessel, nxt) == (1.10971, 19.99017)
assert round(reduction, 1) == 94.4 and round(reduction) == 94
assert abs(reduction - catalog['headline']['reduction']) < .001
race = (base / "src/race.hpp").read_text()
results = (base / "src/delivery.hpp").read_text()
assert f"vesselMs = {vessel}, nextMs = {nxt}" in race
assert f'reveal("{round(reduction)}%"' in race
assert "100× slow motion" in race and "slow = 100," in race
assert "Vessel standalone" not in race
assert "catalog_race::vesselMs" in results and "catalog_race::nextMs" in results
assert all(vessel < row["value"] for row in sheet["latency"]["values"] if row["id"] != "vessel")
print(f"Catalog on Linux ARM64, {linux['rounds']} rounds, {linux['samples']} requests per round")
print(f"p50 {vessel} vs {nxt} ms, {reduction:.3f}% lower")
for key, precision, expected in [
    ("latency", 2, [1.11, 19.99]),
    ("cpu", 1, [72.5, 875]),
    ("memory", 1, [239.2, 397.0]),
    ("build", 2, [1.72, 5.37]),
    ("click", 1, [253.0, 326.1]),
]:
    shown = [round(x, precision) for x in pair(key)]
    assert shown == expected, (key, shown, expected)
    unit = sheet[key]["unit"]
    for x in shown:
        text = f"{x:.{precision}f}" if key != "cpu" or x != int(x) else str(int(x))
        assert f'"{text} {unit}"' in results, (text, unit)
    print(sheet[key]["label"], shown, sheet[key]["unit"])

delivery = report("delivery")
verified = 0
for run in delivery["runs"]:
    assert run["sdk"]["version"] == "0.2.0-alpha.15"
    for engine, js in [("blood", 0), ("next", 136735)]:
        rows = [z for z in run["wire"] if z["variant"] == "form" and
                z["engine"] == engine and z["javaScriptEnabled"]]
        assert len(rows) == run["options"]["visits"]
        for z in rows:
            assert z["jsBytes"] == js == sum(asset["bytes"] for asset in z["js"])
            if engine == "blood":
                assert z["htmlBytes"] == 398
                assert not z["inline"] and not z["js"]
                assert z["visits"][:3] == ["GET 200", "POST 303", "GET 200"]
            verified += 1
assert verified == 12
assert '"Browser JavaScript", "0 B", "136,735 B"' in results
print(f"Checked {verified} form traces with JavaScript enabled.")
print("The tested Vessel server served 398 B HTML, 0 B browser JavaScript.")
print("Next.js App Router transferred 136,735 B external JavaScript.")
