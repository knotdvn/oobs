# Attempt 2 batch performance

## 2026-12-11

Three fresh page loads of `attempt2/index.html` in headless Chrome 159 on an arm64 Mac with 12 logical CPUs. Each trial used the default 12 founders and the Run 10 button. Elapsed time includes worker startup, simulation and publication of the completed batch to the page. The session count increased by ten each time.

| Founders | Runs | Sequence | Workers | Trials (ms) | Median (ms) | Total cycles by trial |
| ---: | ---: | --- | ---: | --- | ---: | --- |
| 12 | 10 | Unavailable | 4 | 292, 357, 259 | 292 | Unreported |

To repeat, serve the Oobs folder over local HTTP, open the same entry point, leave the visible simulation idle and time Run 10 until the batch reports completion. Reload between trials. Append the machine, browser, date and individual times here. World lifetimes vary with random generation.

[Attempt 3 measurements and benchmark method](../attempt3/PERFORMANCE.md)
