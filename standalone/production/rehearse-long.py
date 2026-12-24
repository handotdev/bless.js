"""CI client for the release kit. Exercise the long workloads without hardware attestation."""
import concurrent.futures
import json
import pathlib
import runpy
import tempfile

kit = runpy.run_path("verify.py")
report = kit["REPORT"]
report.update(started=kit["now"](), mode="extended-rehearsal", nativeAttested=False, soaks=[])
try:
    kit["preflight"](False)
    with tempfile.TemporaryDirectory(prefix="vessel-rehearsal-") as directory:
        folder = pathlib.Path(directory)
        kit["transport"](folder)
        with concurrent.futures.ThreadPoolExecutor(max_workers=32) as pool:
            kit["cold"](folder, pool, 100)
            for workers in (1, 8):
                work = folder / str(workers)
                work.mkdir()
                kit["soak"](work, pool, workers, 1830)
    report.update(passed=True)
finally:
    report.update(ended=kit["now"](), nativeVerified=False)
    print(json.dumps(report, sort_keys=True))
