# Runout browser evidence

These are local Chrome captures and observations on the development adapters. Each check read the actual engine from the response header. The reports include the browser version, UTC run time, SHA-256 digest of the app, lib and public file paths and contents, checks completed and the outcome of every automated scan.

| Engine | Report | Catalog | Phone | Detail | Empty state |
| --- | --- | --- | --- | --- | --- |
| Blood | [Checks](blood.json) | [Desktop](blood-catalog.jpg) | [390 px](blood-phone.jpg) | [Blue Hour](blood-blue-hour.jpg) | [Saved](blood-empty.jpg) |
| Node | [Checks](node.json) | [Desktop](node-catalog.jpg) | [390 px](node-phone.jpg) | [Blue Hour](node-blue-hour.jpg) | [Saved](node-empty.jpg) |

Both adapters passed the [keyboard, history, touch, saved-pick and no-JavaScript walk](../../examples/shop/qa/browser.mjs). Each also passed 12 axe-core scans with no violations or incomplete rules. Those scans cover the catalog, Blue Hour, empty saved picks and zero search results at 1440, 390 and 320 CSS pixels. The phone runs use Chrome touch emulation. No physical phone or screen reader was tested. Automated results do not establish full WCAG conformance.

## Reproduce

The [shop README](../../examples/shop/README.md) gives the commands to start each adapter and run the walk. To include axe-core 4.14.1, prepare the optional public test bundle once in `examples/shop` before running the walk.

```sh
mkdir -p .work
curl -fsSL https://registry.npmjs.org/axe-core/-/axe-core-4.14.1.tgz -o .work/axe.tgz
tar -xOzf .work/axe.tgz package/axe.min.js > .work/axe.min.js
```

The script verifies the extracted file's SHA-256 digest before loading it into the test browser. No external requests are needed during the walk. The recorded runs used Node 22.18.0, Playwright 1.66.1 and Chrome 159.0.8154.113 on macOS arm64.
