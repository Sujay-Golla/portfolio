---
title: "One motor on the wrong timer"
date: 2026-08-23
project: flight-controller
kind: devlog
hours: 2
images:
  - { src: /media/koganeee-motors.webp, alt: "Four motors wired to the ESC on a soldering mat" }
---
The gyro works. One motor didn't, because its pin is on a different timer channel from the others and I had configured it wrong. Switching the channel fixed it.
