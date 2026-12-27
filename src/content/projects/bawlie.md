---
title: Bawlie
summary: A ball-shaped rover for loose sand, built for NASA HUNCH.
status: Finished. Design and Prototype finalist.
year: "2025"
order: 11
team: Zahra Hassanali, Alvik Maharajan, Rachel Hudyma and Armaan Sekhar
video: /media/bawlie-5.mp4
videoAlt: The clear ball rover rolling through sand
cover: /media/bawlie-5-poster.webp
band: "#f0b45a"
still: /posters/ball.webp
angles:
  robotics: A sealed ball that drives itself from the inside, balanced by a PID loop on a filtered IMU angle.
  embedded: Complementary filter and PID loop on an MPU-6050, with live video from an ESP32 camera.
facts:
  - { label: Balance, value: "MPU-6050, complementary filter, PID" }
  - { label: Video, value: ESP32 camera }
links:
  - { label: Repository, url: "https://github.com/Sujay-Golla/hunch25" }
---
Wheels dig into loose sand. A ball spreads its weight and keeps its electronics sealed inside. The motor hangs in the middle and turns arms fixed to the shell. A servo swings a weight along the bottom to move the centre of gravity and steer.

## Staying upright

An IMU measures how far the inside has tipped. A complementary filter trusts the gyro for fast changes and the accelerometer for the long term, and a PID loop uses that angle to stop it tumbling.

## Tests

We tested the drive in sand, a six-foot drop, the ejection box and the live video link.

![Rolling out after a six-foot drop into sand](/media/bawlie-1.mp4 "After a six-foot drop into sand") ![The ejection box](/media/bawlie-2.mp4 "Ejection box") ![Live video on a phone](/media/bawlie-3.mp4 "Live video from the ESP32 camera")

![Our display board, with the rover in a tray of sand](/media/bawlie-stand.webp "Our table at the NASA HUNCH final design review, 2025")
