# Static chart render CPU check

Non-build ordinary chart rendering and motion-position controls no longer create/sort a full per-mark animation plan that is not used. Active builds and animation track timestamps still use the original plan. Timeline, dataset worker, slide order, hosted AI and export modules are unchanged.

Run `CHARTFORM_PERF=1 node tests/static-render-performance.cjs` for an alternating 40-run microbenchmark of the actual SVG renderer plus two motion-position control updates in an isolated Node VM. The baseline restores unconditional animation-plan allocations; the deterministic test asserts identical SVG strings for 71 chart/infographic templates, five motion modes and static/animated/partial frames. It also verifies exact control output and build track/step/timing data for cascade, together and sequential modes with automatic/click triggers.

Synthetic values include blanks, zeros and negatives. On one M4 Mac, three 500×8 runs measured median CPU time of 14.31→10.06 ms, 15.32→11.10 ms and 14.34→10.13 ms (27.5–29.7% less). A typical 12×3 chart measured 0.193→0.153 ms (~21%, only ~0.04 ms absolute). These numbers describe the isolated renderer/control code, not browser startup, full Studio edit latency, memory usage or production device performance. No browser or model was started for this test. WebKit Playwright binary was not installed.
