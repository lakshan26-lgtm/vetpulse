# M17 performance measurements

23 December 2026 · Windows x64, Intel Core i5-8265U, Node 26.15.1, pnpm 11.25.0, in-process PGlite. Local development machine under variable browser load. These results describe synthetic local runs only. No production SLA or capacity is inferred.

## Database

Run `node scripts/qa-benchmark.mjs` from the repository root. The script uses two seeded clinics and populates one with 2,000 synthetic patients and contacts, 500 scheduled appointments, 30 verified owner links and 500 mock queue entries. It snapshots the fixture before the read-policy change and restores it to a separate in-memory instance. Counts of 2,000 pets, 500 visits and 500 jobs matched. Auth and Storage are stand-ins. The snapshot excludes later payment-retry DDL, object bytes, hosted keys, cron and network extensions.

Each read has one warm-up and ten timed executions. Times include SQL execution and transfer into Node. Before and after runs use the same data, role and process. The policy change replaces repeated per-row membership checks with an uncorrelated membership subquery protected by live-account RLS. The second run benefits from warm caches. Patient and calendar results were checked for 500 and 335 rows respectively.

| Operation | Before median / maximum ms | After median / maximum ms |
| --- | --- | --- |
| Hospital dashboard RPC | 8.40 / 15.36 | 5.83 / 7.09 |
| 500-patient page | 197.32 / 266.87 | 6.39 / 10.21 |
| Seven-day appointment calendar | 81.77 / 112.91 | 12.34 / 17.57 |
| Patient report | Not measured | 20.23 / 23.81 |
| Patient event history | Not measured | 0.74 / 1.34 |
| Owner list RPC, 25 rows | Not measured | 5.13 / 13.08 |

One claim of 20 mock jobs took 6.24 ms. This measures claiming only. The fixture has no long SOAP histories. Longitudinal medical history retrieval, live API latency, staff dashboard rendering time, broker delivery, actual Realtime messaging latency and sustained throughput are NOT RUN. Measure again on a staging clone with controlled load before sizing infrastructure.

## Web

Billing was eagerly imported for authenticated routes. Loading it on demand reduced the route chunk from 338,811 to 329,114 bytes. The production main chunk remains about 571 kB minified and 181 kB gzip. Vite emitted its large-chunk warning. Audit first-page dependency loading before adding modules. The build also reports nonfatal upstream Zod annotation warnings.

Playwright measured navigation start through visibility of the Personalize button against the local Vite production preview. The first sample uses a new page. Later samples reuse that page at each width. Each value is one observation in ms under parallel load, not a percentile or Web Vitals measurement. Both Chromium channels log the engine name, so their samples are kept distinct without inferring channel order.

| Engine sample | 360 | 390 | 768 | 1024 | 1280 | 1440 | 1920 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium A | 1494 | 255 | 227 | 216 | 162 | 144 | 186 |
| Chromium B | 828 | 252 | 245 | 164 | 174 | 344 | 311 |
| Firefox | 2107 | 837 | 1101 | 705 | 1363 | 1128 | 607 |
| WebKit | 785 | 431 | 409 | 462 | 874 | 351 | 875 |

Next priorities are server-side patient filtering, request-count tracing for shared directory lookups, first-page bundle reduction and measurements under real authenticated network conditions.
