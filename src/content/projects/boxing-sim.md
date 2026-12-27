---
title: Boxing simulator
summary: Two robot arms that copy your punches, read from motion sensors on your arms.
status: One-player hackathon prototype.
year: "2026"
order: 8
team: Arush Sastry and Sreekar
scene: boxing
band: "#ff6a3c"
cover: /media/boxing-cad.webp
angles:
  robotics: A pair of three-joint arms driven by your own shoulder and elbow angles.
  electrical: Four IMUs, a set of high-torque servos on their own buck converters, and one small controller.
  embedded: A dual-core RP2040, with one core reading four IMUs at 100 Hz while the other drives the servos.
facts:
  - { label: Arms, value: "Two, three joints each" }
  - { label: Sensing, value: "Four MPU-6050 IMUs in armbands" }
  - { label: Controller, value: RP2040 }
  - { label: Drive, value: "MG996R servos, belts and 608 bearings" }
links:
  - { label: "Code and CAD", url: "https://github.com/Sujay-Golla/boxing-sim-outpost" }
---
We like VR and we like combat sports, so for the Open Sauce hackathon we built a boxing game where the punches are real motion. We planned a two-player spar, then cut it to one player who scores points for clean moves, because parts and time ran short.

![Wiring of the controller, IMUs and servos](/media/boxing-wiring.webp "Four IMUs and six servos around one RP2040")

The buttons above play punches on our CAD model. The timing is animated, not recorded.

## Reading a punch

An armband on each upper arm and forearm holds an IMU. The upper arm gives both shoulder angles directly. The elbow is the difference between the two pitches, so it stays right however the whole arm is tilted.

## One core each

One RP2040 core only reads the sensors. The other smooths the angles, moves the servos and draws the screen, so a slow screen update can't delay a reading.
