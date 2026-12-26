# Vessel full-stack release checklist

Use the regular build for the first public full-stack release. Keep standalone experimental. Reserve a general availability claim for a release that also passes the operating checks below.

## What to ship

| App | Build and run | Contract |
| --- | --- | --- |
| Full-stack app | `npm run build` then `npm start` | Blood handles HTTP on supported targets. Node.js executes React, loaders, actions and API routes. Ship the build, production dependencies, manifest and runtime files. |
| Direct Node listener | Same build, then `npm start -- --engine node` | Same application and npm packages. Use this for larger configured limits, other Node hosts or deployments that require a Node HTTP server. |
| Public static content | `npm run export` | Serve `dist/` with a static host. No request-time execution. |
| Self-contained executable | `npm run build -- --standalone` | Opt in to embedded V8 and a limited Node API surface. Run the emitted executable on its target platform. Check [supported features](framework.md#standalone-runtime) first. |

Do not silently change targets. A successful link cannot tell us about runtime files, dynamic package behavior, host timeouts or the application's deployment policy. Use the [regular server](framework.md#deploy-a-full-stack-app) when unsure.

## P0 - Before publishing a full-stack alpha

1. **Verify the exact packages.** Require [package checks](../../.github/workflows/release-checks.yml) on Linux x64, Linux ARM64 and Apple silicon. Confirm the generator on Node 24 and 26, plus the release suite on the pinned Node 22 version. The native jobs must verify the same receipt as the packer. Review the three lockfile audits, the native inventory and any conditional advisory checks on each target. Stop on mismatched bytes, unexplained findings or skipped required jobs.
2. **Deploy a private canary behind the intended proxy.** Set the public `VESSEL_ORIGIN`, constrain forwarded hosts, use a non-root process and persist data outside the image. Check anonymous and signed-in reads from two sessions, rejected unauthorized writes, a valid write, a duplicate retry and a stale write. Verify private data stays out of shared reads, assets and logs. Test both HTML and client navigation.
3. **Exercise failure and recovery.** Through the real proxy, check a no-script form, a multipart upload, a rejected oversize request, a streamed shell, a cancelled stream and the next successful request. Record the effective limits and time to first byte. Check for buffering and premature disconnects. A raw client can see a connection close when the native listener rejects a body before the renderer.
4. **Rehearse rollback.** Keep the previous image and hashed assets available. Open a page on release A, deploy B, navigate and submit once from the original tab. Drain A with a write in flight, then roll back. Require a single committed write, readable data in both versions, a usable page and closed pool connections. Use backward-compatible schema changes throughout.
5. **Align the launch materials.** Use the approved public versions, matching starter lock and published runtime digests. Run the documented examples against the candidate. Verify the website's pinned version and starter download separately. Keep the alpha label and deployment restrictions visible.

An emulator or local loopback run is useful evidence. Neither clears the hosted or staging checks. See [release prerequisites and publishing](README.md#release-prerequisites) before merging to a branch that publishes automatically.

## Reproduce locally

Use a clean checkout, the pinned CI Node version, npm 10 and Chrome. These commands build and test private previews. They do not publish.

```sh
set -e
npm ci --ignore-scripts --include=dev --include=optional
npm run test:checkout
npm run test:npm -- --browser
bash .github/scripts/audit-release.sh
node .github/scripts/native-inventory.mjs --audit
node standalone/tests/payload-sanitizer.mjs
node tests/dev-overlay.mjs --packed
node tests/server-limits.mjs
node tests/shutdown.mjs --packed
node tests/native-supervisor.mjs --packed
node tests/prerender.mjs --packed --browser
node tests/prerender-archive.mjs --packed
node tests/prerender-docs.mjs --browser
node tests/delivery-demo.mjs --packed
node tests/uploads.mjs --browser
node tests/stream-pages.mjs --browser
node tests/forms.mjs --packed --browser
node tests/shop-actions.mjs --packed --browser
node tests/rollout.mjs
node tools/docs-test.mjs --packed
```

- Repeat the upload, streaming and rollout browser checks with `VESSEL_TEST_BROWSER=firefox` and `VESSEL_TEST_BROWSER=webkit` where the matching Playwright browsers are installed. The rollout test uses a local HTTP proxy, two separately compiled versions, SQLite and fixture sessions. It keeps hashed assets from both builds available.
- To rehearse a change of SDK, run `node tests/rollout.mjs --from .work/vessel-react-0.2.0-alpha.18.tgz` with a local copy of the SDK pinned by the [website lockfile](../../examples/docs/package-lock.json). The test checks the archive before extracting it. One anonymous tab visits a live page, navigates to two prerendered guides after the upgrade and returns to live rendering after rollback. Another tab saves a record across the upgrade. A second user's write must finish while the new server shuts down.
- With Docker running, use `node tests/starter-container.mjs` for the generated image. Run `node tests/linux-runtime.mjs` with both architectures of the pinned image available locally. It disables pulls and network access. `VESSEL_TEST_IMAGE` can select another installed test image. Record the actual version and any emulation.
- Optionally run `node tests/delivery-proxy.mjs` after packing. It needs Docker, OpenSSL, tar and local copies of the [starter's Node image](template/Dockerfile.vercel) and the [pinned nginx image](../../tests/delivery-proxy.mjs) for the host architecture. It shares a loopback network between two unprivileged containers, opens no host ports and trusts a temporary certificate only in the test client. It exercises default Vessel and direct Node over HTTP/2 with a 128 KiB body limit and response buffering off. Check your deployment separately with its own proxy, timeouts, storage and certificates.
- For the hosted staging test, run `node tests/delivery-proxy.mjs --staging --from .work/website.tgz` with the SDK pinned by the website. Add `--pull` to download both pinned images. The test creates a private Docker network, checks TLS and host filtering across separate nginx and app containers, and measures delivery of the React shell. It keeps an HTTP/2 session open across the SDK upgrade, a renderer crash and rollback. Both versions read the same disposable database outside the application directories. The test removes its containers and network on exit.
- On a managed host, check whether disconnects reach the renderer. For example, Vercel’s Container preset can keep a stream open after its client leaves. Use a deadline on expensive work and verify cleanup on the deployed URL. Test disconnect propagation behind a proxy that supports it before relying on automatic cancellation.
- Keep the commit, manifest, receipt, audit output, platform, proxy settings and redacted canary results together. Never publish the private installers.

## P1 - Before recommending general availability

| Area | Required evidence |
| --- | --- |
| Network boundary | Independent review of Blood's HTTP parsing and proxy integration for the supported deployment topology. Retain the trusted proxy requirement. |
| Data and identity | A real production driver, migrations, expiring sessions, transactional writes and reconnect recovery under concurrent load. Share invalidation or revision updates across replicas. Check cache freshness after edits and failover. |
| Operations | A sustained test through the intended proxy on more than one replica. Budget latency, memory, open connections, cancellations, errors and drain time against an explicit workload. Verify alerts with a failure and a successful recovery. |
| Support | Publish the tested OS and Node matrix, upgrade and rollback steps, issue intake and a process for handling runtime dependency updates. |

## P2 - Revisit standalone independently

Keep npm compatibility explicit. Browser packages are bundled normally. Portable server packages can link into V8. Native Node addons, runtime filesystem assumptions and unsupported Node APIs need the regular server. A small SQLite demo proves one driver path.

Before promoting standalone, require production V8 validation beyond the retained QuickJS harness, a supported package matrix, and equivalent or explicitly scoped behavior for routing, errors, uploads, streaming SSR, shutdown, logs and resource limits. Verify each shipped native target. Consider a single default only when representative apps run unchanged and deployment diagnostics explain every supported exception.
