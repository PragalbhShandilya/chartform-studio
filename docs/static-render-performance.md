# Static chart render CPU check

Non-build ordinary chart rendering and motion-position controls no longer create/sort a full per-mark animation plan that is not used. Active builds and animation track timestamps still use the original plan. Timeline, dataset worker, slide order, hosted AI and export modules are unchanged.

Run `CHARTFORM_PERF=1 node tests/static-render-performance.cjs` for an alternating 40-run microbenchmark of the actual SVG renderer plus two motion-position control updates in an isolated Node VM. The baseline restores unconditional animation-plan allocations; the deterministic test asserts identical SVG strings for 71 chart/infographic templates, five motion modes and static/animated/partial frames. It also verifies exact control output and build track/step/timing data for cascade, together and sequential modes with automatic/click triggers.

Synthetic values include blanks, zeros and negatives. On one M4 Mac, three 500×8 runs measured median CPU time of 14.31→10.06 ms, 15.32→11.10 ms and 14.34→10.13 ms (27.5–29.7% less). A typical 12×3 chart measured 0.193→0.153 ms (~21%, only ~0.04 ms absolute). These numbers describe the isolated renderer/control code, not browser startup, full Studio edit latency, memory usage or production device performance. No browser or model was started for this test. WebKit Playwright binary was not installed.

## Indexed animated presenter rendering

The animated SVG renderer now builds a first-match track index on the temporary rendering plan. It preserves original track ordering and custom-path animation numbers, and never stores an index globally or on the original project. The existing live step application is unchanged.

On one Apple Silicon M4 Mac using headless Chromium, a warmed alternating comparison of the same renderer (20 SVG runs and 10 native draw + forced-layout runs per mode) measured the following synthetic charts. The baseline reconstructs the prior renderer callsites, which use the original linear lookup:

| Chart | SVG generation median / p95 | Native draw + layout median / p95 |
| --- | --- | --- |
| 12 × 3 | 0.20 / 0.30 → 0.20 / 0.30 ms | 2.75 / 4.10 → 2.50 / 3.00 ms |
| 200 × 8 | 8.30 / 12.60 → 4.50 / 5.40 ms | 40.65 / 58.50 → 37.55 / 47.70 ms |
| 500 × 8 | 34.05 / 34.60 → 11.70 / 13.00 ms | 111.95 / 137.40 → 91.80 / 133.70 ms |

The larger synthetic fixture had 3,767 animation tracks, 4,039 build wrappers and 11,962 SVG descendant elements. A separate small, 18-track prepared deck slide measured 1.20 ms before and after for native draw + layout. No speed improvement is claimed for that small slide. These are synchronous local timing samples, not frame-presentation latency, production performance, or measured memory savings.

Run the deterministic `node tests/motion-build.cjs` and `node tests/static-render-performance.cjs` regressions for duplicate-key, custom-path and exact SVG parity. The optional headless `tests/presenter-build-track-index-browser.cjs` benchmark also accepts a specific local synthetic 12-slide presentation fixture containing an animated marker; it does not write or upload that fixture. It compares exact SVG strings at multiple frames and verifies native step and reduced-motion behavior.
