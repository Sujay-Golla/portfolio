---
title: AR Debugger
summary: Put on a headset, look at your circuit, and see its live data floating beside it.
status: Won Warp Best Developer Tool at Hack the North 2026, first of 47.
year: September 2026
order: 6
team: A hackathon team, with Jeffrey Zhu
scene: ardb
band: "#ffab4a"
still: /posters/bench.webp
angles:
  robotics: Live plots, logs and camera feeds from several robots at once, placed where the hardware is.
  electrical: See a sensor's output next to the sensor, without running a cable back to a laptop.
  embedded: An Arduino library that sends typed telemetry over MQTT with a checksum, and backs off when the network drops.
  software: A binary telemetry protocol, an MQTT broker and a WebXR client that draws the right plot for each data type.
facts:
  - { label: Device, value: C++ Arduino library over MQTT }
  - { label: Display, value: TypeScript and WebXR on a Quest headset }
  - { label: Rate in the demo, value: 5 Hz }
  - { label: Checksum, value: CRC-16/CCITT-FALSE }
---
Debugging a robot usually means watching numbers scroll on a laptop while the robot does something odd behind you. We put the numbers next to the robot.

## On the device

Registering a topic takes a name and a type, such as a log line, a number, a three-axis vector or a JPEG frame. The library publishes the raw bytes with a CRC, sends metadata so the headset knows how to draw them, and drops samples rather than block your loop when the connection is lost.

The plot above does the same thing in your browser. Move over it to make readings. The line under it is the actual 14-byte packet: three little-endian floats and a CRC with the high byte first.

## In the headset

The client reads the metadata and picks a view for each type: a line plot, an orientation, a log or a camera panel. We ran several boards at once through one broker.
