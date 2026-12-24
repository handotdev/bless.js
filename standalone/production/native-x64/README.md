# Vessel on a native Linux x86-64 machine

This offline kit starts private test binaries on loopback. Run it as an ordinary user on an x86-64 Linux machine with a local writable temporary directory, /proc, Bash or sh, GNU sha256sum, and Python 3.9+ with sqlite3. Debian 12 is a suitable baseline. The exact dynamic loader, libraries and versioned symbol requirements are in release.json. Python is only the test client. Each server starts with PATH=/absent, no application directory, and no Node installation required.

Verify the outer .tar.gz against its separately supplied SHA-256 before unpacking. Keep the extracted folder intact. The scripts check the internal files again. From the extracted directory run

```sh
./verify.sh --preflight > ../preflight.json
./verify.sh --rehearse > ../rehearsal.json
```

The rehearsal uses the same tests with two fresh rollouts and short endurance runs. It always leaves `nativeVerified` false. The CPU check looks for common emulators. No guest-only check can establish hardware provenance. Confirm the host architecture with the operator. Only on actual x86-64 hardware without CPU translation run

```sh
./verify.sh --confirm-native-x64 > ../native-result.json
```

Allow about 65–90 minutes without suspension. Progress goes to stderr. Keep the JSON result and the original SHA-256 together. A nonzero exit, a missing result, a failed check, a translation marker, or a rehearsal cannot qualify the target. The full run requires 100 fresh rollouts with two eight-worker servers, 32 private saves per rollout, independent reads, ten abrupt restarts, SQLite checks, and at least 70,000 verified requests over 30.5 minutes at each of one and eight workers. Only the disposable app processes and databases created in the private test directory are affected.

Each endurance run checks contention against an independent writer, adds and removes records in private sessions, renders pages and checks anonymous reads. Batches contain 36 verified responses, including eight writes. The client samples process memory and open file descriptors once a minute. This fixture requires RSS under 512 MiB and fewer than 1,024 descriptors. Compared with samples 6 through 10, the final five samples must show median growth of at most 64 MiB and 16 descriptors. These are regression thresholds for the supplied apps. Your own app needs separate capacity testing.

Keep the JSON file unchanged. The release maintainer can check it against the original release inventory with `node standalone/production/native-result.mjs /path/to/native-result.json` from the Vessel checkout. The machine running the kit needs no Node, credentials, outbound connectivity, Docker, Git, registry or project checkout.
