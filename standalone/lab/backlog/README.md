# Give queued work priority

The [first worker-write study](../early-write/RESULTS.md) saw a throughput loss at 32 clients on the Mac. A worker issuing a write is unavailable to render the next page. This follow-up keeps the socket lifetime rules and changes one scheduling decision.

When a worker takes a command, [the policy](policy.mjs) remembers whether more work was waiting in that worker’s queue. It uses the count already protected by the mailbox lock. When more work was waiting, the response goes back to Blood as usual. Otherwise the worker may try the original single nonblocking write. No route, payload type, request origin, worker count or benchmark setting selects the policy.

This is a hint. A new command can arrive during rendering. An asynchronous completion may see the hint from a different request. Neither situation grants permission to write. The [existing guard](../early-write/permit.c) still checks the connection key and the grant, and cancellation still revokes the grant before the descriptor can be reused.

## Reproduction

The experimental hosts are separate from the distributable SDK. The [driver](run.mjs) uses local loader hooks in the benchmark process on Node 22.18.0. It reuses the original harness and records the driver, policy and [additional C probe](probe.c) beside the original inputs. The probe queues two commands and checks the bytes on either side of the completion acknowledgement. The first response must wait for Blood. The second must arrive directly. Wire tests require both paths to run with one worker. The shared raw data format calls the experimental arm `early`. Use the `backlog-` study names to select this variant.

From the repository root after setting up the [native and benchmark inputs](../early-write/README.md#repeat), use a fresh label for each step. The commands below show the selected labels. To replay without starting servers or building, use `npm run review:vessel -- --bench`.

```sh
driver=standalone/lab/backlog/run.mjs
for target in darwin-arm64 linux-arm64
do
  node "$driver" build backlog-host-01 "$target"
done
node "$driver" native-test backlog-native-01 backlog-host-01
for target in darwin-arm64 linux-arm64
do
  node "$driver" check backlog-check-01 "$target" backlog-host-01
done
node "$driver" mac backlog-mac-study-01 study backlog-check-01 vessel-production-01
node "$driver" linux backlog-linux-study-01 study backlog-check-01
node "$driver" compare --check
```

## What changed

[In 18 paired rounds](RESULTS.md) at 32 clients, median fresh HTML throughput was within 1% of the release on both systems. At one connection the Linux guest gained 15.3% in HTML and 28.3% in JSON. The Mac gained 4.5% and 4.1% respectively. The Mac used slightly more CPU per response at low load. The load generator shared the machine with the servers. All Linux processes ran in the same guest. Workspace file size checks ran near the end of the Linux test. The omit-one column keeps the effect of individual rounds visible.

## Decision after testing the shop

[Mixed traffic](SHOP.md) changed the decision. In the Linux guest, the new path gained 1% at one client, with even smaller differences at four or 32 clients. On the Mac, one worker lost 1.5% at 32 clients. Four workers gained 5.3% but that gain depended on which server ran first. Every test for private lists, persistence and client cancellation passed. These gains do not justify a second code path for writing to sockets in the current SDK.

The [shop driver](shop.mjs) uses [the same client](shop-client.mjs) against both hosts. To replay the archived studies from the checkout root, run

```sh
node standalone/lab/backlog/shop-report.mjs --check
```

To collect new samples after building the hosts, use unused labels and run each command separately. The Linux command uses the local Docker engine. The checked-in report is pinned to `backlog-shop-mac-study-01` and `backlog-shop-linux-study-01`.

```sh
node standalone/lab/backlog/shop.mjs my-shop-mac-01 darwin-arm64 study
node standalone/lab/backlog/shop.mjs my-shop-mac-01 --check
node standalone/lab/backlog/shop.mjs my-shop-linux-01 linux-arm64 study
node standalone/lab/backlog/shop.mjs my-shop-linux-01 --check
```
