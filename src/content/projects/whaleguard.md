---
title: WhaleGuard
summary: Predicts where North Atlantic right whales will be, so ships can slow down before they get there.
status: Finished with a team in May 2026.
year: March to May 2026
order: 15
team: Neural Network Navigators, RBC Borealis Let's Solve It
band: "#2c8fe6"
still: /posters/whale.webp
angles:
  software: Random forest and XGBoost on satellite ocean data, 0.906 ROC-AUC, with thresholds set to keep recall at 80% or better.
facts:
  - { label: Data, value: "65,000+ records from satellite ocean data" }
  - { label: Random forest, value: 0.906 ROC-AUC }
  - { label: XGBoost, value: 0.899 ROC-AUC }
links:
  - { label: Repository, url: "https://github.com/ParthB21/WhaleGuard_RBC_LSI" }
---
Buoys can only report a whale that is already in the shipping lane. We tried to predict habitat in the Gulf of St. Lawrence from sea temperature and other satellite measurements.

## Choosing what to miss

Missing a whale is worse than a false alarm, so we fixed recall at 80% or better and compared models from there. Holding that line means more than half the alarms are false.

Move the slider to see the trade on our XGBoost model's test set.
