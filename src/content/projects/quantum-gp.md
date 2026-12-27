---
title: Quantum Gaussian process benchmark
summary: Do quantum kernels give uncertainty estimates you can rely on? A fair comparison with classical ones.
status: Started in September 2026 with a team of eight.
year: September 2026 to present
order: 17
team: UTMIST, which I lead on this project
band: "#8f7bff"
still: /posters/gp.webp
angles:
  software: A reproducible benchmark with equal tuning budgets, repeated seeds and tests for calibration.
links:
  - { label: Repository, url: "https://github.com/Sujay-Golla/Quantum-GP-Benchmark" }
---
A Gaussian process predicts a value and says how sure it is. The band widens where it has seen nothing. We're testing whether quantum kernels are honest about that.

## Keeping it fair

The quantum kernels go up against strong classical ones with the same data splits and tuning budget. We score calibration, interval coverage and how well each one guides Bayesian optimization.
