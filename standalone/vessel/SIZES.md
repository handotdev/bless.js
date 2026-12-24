# What ships in Vessel

[Try the shop](../START-HERE.md) · [Verify the files](VERIFICATION.md) · [Recorded builds](../evidence/vessel/releases/candidate-02/release.json) · [SHA-256](../artifacts/vessel/SHA256SUMS)

The Mac record shop is **46.44 MiB** as a single executable, **16.91 MiB** as a gzip stream. The native host occupies 94.0% of its file. Changing the app usually changes a small fraction of the download. The landing page is an exception because the site offers the complete starter archive as a downloadable asset.

## Development packages

The [SDK](../artifacts/vessel/packages/manifest.json) is 56,770,536 bytes compressed. It carries native hosts and ordinary listeners for three targets. The 56,629,309-byte starter already includes the SDK. Both stay on the development machine. A deployment uses the chosen executable plus explicitly configured state such as a writable SQLite location.

## Native build inputs

The [V8 and Temporal archives](../evidence/vessel/engine-inputs.json) are static library **inputs in bytes**. The linker selects, merges and removes code. The prebuilt host column counts the resulting reusable file, including Blood, V8, native integrations and platform metadata. There is no separately loaded JS engine file. We cannot attribute an exact share of linked machine code to V8 alone from these measurements.

| Target | V8 input | Temporal input | Prebuilt host | First build s | Repeat s |
| --- | --- | --- | --- | --- | --- |
| darwin-arm64 | 158,309,696 | 21,923,656 | 45,875,872 | 7.62 | 9.87 |
| linux-arm64 | 205,523,332 | 28,682,016 | 51,431,856 | 5.28 | 9.28 |
| linux-x64 | 209,471,970 | 27,695,144 | 52,717,544 | 4.21 | 8.37 |

The two native clocks cover [host compilation and linking](../evidence/vessel/hosts/release-01/) and [its repeat](../evidence/vessel/hosts/release-02/). Inputs, dependencies and toolchain layers were already prepared. An app build reuses these hosts.

## Every deployment file in bytes

Host ends at the payload offset. Signing replaces the Mac template signature. Assets include the public files, CSS and browser chunks stored in their original form. Asset gzip counts additional precompressed copies. Other includes metadata, framing, alignment and any final code signature. The first seven byte columns sum to the file length. File gzip measures compressing the entire runnable file for distribution. Unpack it before running. These are disk sizes, separate from browser traffic and resident memory.

### darwin-arm64

| App | Host | Routes | Server JS | Assets | Asset gzip | Notices | Other | File | File gzip |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [starter](../evidence/vessel/releases/candidate-02/darwin-arm64-starter.json) | 45,768,216 | 957 | 257,642 | 271,091 | 75,782 | 1,938,283 | 114,237 | 48,426,208 | 17,580,526 |
| [dynamic-hello](../evidence/vessel/releases/candidate-02/darwin-arm64-dynamic-hello.json) | 45,768,216 | 1,286 | 259,042 | 231,329 | 71,992 | 1,938,283 | 114,188 | 48,384,336 | 17,539,972 |
| [greetings-full](../evidence/vessel/releases/candidate-02/darwin-arm64-greetings-full.json) | 45,768,216 | 2,295 | 269,639 | 2,332,204 | 72,682 | 1,940,474 | 118,522 | 50,504,032 | 17,759,650 |
| [record-shop](../evidence/vessel/releases/candidate-02/darwin-arm64-record-shop.json) | 45,768,216 | 3,717 | 286,097 | 468,892 | 115,306 | 1,938,283 | 115,025 | 48,695,536 | 17,728,106 |
| [stress](../evidence/vessel/releases/candidate-02/darwin-arm64-stress.json) | 45,768,216 | 1,086 | 261,498 | 253,665 | 71,565 | 1,938,283 | 114,199 | 48,408,512 | 17,538,394 |
| [landing](../evidence/vessel/releases/candidate-02/darwin-arm64-landing.json) | 45,768,216 | 5,395 | 381,287 | 58,749,556 | 171,337 | 1,938,283 | 229,222 | 107,243,296 | 76,158,343 |
| [label-maker](../evidence/vessel/releases/candidate-02/darwin-arm64-label-maker.json) | 45,768,216 | 643 | 345,817 | 234,938 | 74,881 | 1,939,372 | 114,437 | 48,478,304 | 17,569,832 |
| [crate](../evidence/vessel/releases/candidate-02/darwin-arm64-crate.json) | 45,768,216 | 1,444 | 261,249 | 274,380 | 76,673 | 1,938,283 | 114,299 | 48,434,544 | 17,581,954 |

### linux-arm64

| App | Host | Routes | Server JS | Assets | Asset gzip | Notices | Other | File | File gzip |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [starter](../evidence/vessel/releases/candidate-02/linux-arm64-starter.json) | 51,431,856 | 957 | 257,642 | 271,091 | 75,782 | 1,938,283 | 1,079 | 53,976,690 | 19,195,761 |
| [dynamic-hello](../evidence/vessel/releases/candidate-02/linux-arm64-dynamic-hello.json) | 51,431,856 | 1,286 | 259,042 | 231,329 | 71,992 | 1,938,283 | 1,082 | 53,934,870 | 19,155,251 |
| [greetings-full](../evidence/vessel/releases/candidate-02/linux-arm64-greetings-full.json) | 51,431,856 | 2,295 | 269,639 | 2,332,204 | 72,682 | 1,940,474 | 1,291 | 56,050,441 | 19,372,616 |
| [record-shop](../evidence/vessel/releases/candidate-02/linux-arm64-record-shop.json) | 51,431,856 | 3,717 | 286,097 | 468,892 | 115,306 | 1,938,283 | 1,311 | 54,245,462 | 19,345,034 |
| [stress](../evidence/vessel/releases/candidate-02/linux-arm64-stress.json) | 51,431,856 | 1,086 | 261,498 | 253,665 | 71,565 | 1,938,283 | 1,059 | 53,959,012 | 19,154,983 |
| [landing](../evidence/vessel/releases/candidate-02/linux-arm64-landing.json) | 51,431,856 | 5,395 | 381,287 | 58,749,556 | 171,337 | 1,938,283 | 1,394 | 112,679,108 | 77,660,036 |
| [label-maker](../evidence/vessel/releases/candidate-02/linux-arm64-label-maker.json) | 51,431,856 | 643 | 345,817 | 234,938 | 74,881 | 1,939,372 | 1,141 | 54,028,648 | 19,186,146 |
| [crate](../evidence/vessel/releases/candidate-02/linux-arm64-crate.json) | 51,431,856 | 1,444 | 261,249 | 274,380 | 76,673 | 1,938,283 | 1,104 | 53,984,989 | 19,197,908 |

### linux-x64

| App | Host | Routes | Server JS | Assets | Asset gzip | Notices | Other | File | File gzip |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [starter](../evidence/vessel/releases/candidate-02/linux-x64-starter.json) | 52,717,544 | 957 | 257,642 | 271,091 | 75,782 | 1,938,283 | 1,076 | 55,262,375 | 20,021,213 |
| [dynamic-hello](../evidence/vessel/releases/candidate-02/linux-x64-dynamic-hello.json) | 52,717,544 | 1,286 | 259,042 | 231,329 | 71,992 | 1,938,283 | 1,079 | 55,220,555 | 19,980,520 |
| [greetings-full](../evidence/vessel/releases/candidate-02/linux-x64-greetings-full.json) | 52,717,544 | 2,295 | 269,639 | 2,332,204 | 72,682 | 1,940,474 | 1,288 | 57,336,126 | 20,195,904 |
| [record-shop](../evidence/vessel/releases/candidate-02/linux-x64-record-shop.json) | 52,717,544 | 3,717 | 286,097 | 468,892 | 115,306 | 1,938,283 | 1,308 | 55,531,147 | 20,167,915 |
| [stress](../evidence/vessel/releases/candidate-02/linux-x64-stress.json) | 52,717,544 | 1,086 | 261,498 | 253,665 | 71,565 | 1,938,283 | 1,056 | 55,244,697 | 19,979,189 |
| [landing](../evidence/vessel/releases/candidate-02/linux-x64-landing.json) | 52,717,544 | 5,395 | 381,287 | 58,749,556 | 171,337 | 1,938,283 | 1,391 | 113,964,793 | 78,484,389 |
| [label-maker](../evidence/vessel/releases/candidate-02/linux-x64-label-maker.json) | 52,717,544 | 643 | 345,817 | 234,938 | 74,881 | 1,939,372 | 1,138 | 55,314,333 | 20,010,325 |
| [crate](../evidence/vessel/releases/candidate-02/linux-x64-crate.json) | 52,717,544 | 1,444 | 261,249 | 274,380 | 76,673 | 1,938,283 | 1,101 | 55,270,674 | 20,022,801 |

## Everyday builds in seconds

Two fresh Mac project trees, Node v22.18.0 and npm 10.9.3. Install includes the offline starter from the shipped generator. The wall clock includes the npm command, type checking, compilation, packaging and signing. CLI is the internal build timer inside that interval. Each first and second executable matched byte for byte. Use the [interleaved build study](../frameworks/results.html#build-production/clean/next) for repeat and edit comparisons.

| App | Install 1 | Install 2 | Wall 1 | Wall 2 | CLI 1 | CLI 2 |
| --- | --- | --- | --- | --- | --- | --- |
| starter | 1.19 | 1.64 | 1.50 | 1.72 | 0.78 | 1.15 |
| dynamic-hello | 1.15 | 2.61 | 1.27 | 3.67 | 0.74 | 2.73 |
| greetings-full | 1.10 | 3.02 | 1.26 | 3.06 | 0.78 | 2.52 |
| record-shop | 2.09 | 1.19 | 2.98 | 1.39 | 2.25 | 0.89 |
| stress | 2.13 | 1.17 | 2.09 | 1.96 | 1.23 | 1.43 |
| landing | 1.77 | 1.21 | 1.88 | 1.82 | 1.33 | 1.30 |
| label-maker | 1.30 | 1.66 | 2.01 | 1.38 | 1.28 | 0.89 |
| crate | 1.29 | 2.52 | 1.30 | 1.92 | 0.75 | 1.40 |

Run `node standalone/vessel/sizes.mjs --check` to replay the inventories. `--gzip` additionally reads, hashes and recompresses every released executable. The original measurements used Node v22.18.0. A different zlib build may emit different gzip lengths.
