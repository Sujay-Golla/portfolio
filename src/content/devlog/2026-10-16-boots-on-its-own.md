---
title: "It boots without me holding a button"
date: 2026-10-16
project: koganeee
kind: devlog
hours: 4
images:
  - { src: /media/koganeee-screen.webp, alt: "Card on the display" }
  - { src: /media/koganeee-radio.webp, alt: "Radio transmitter and configurator" }
---
I spent an hour learning to remove a surface-mount resistor, and now I don't have to hold SW3 to boot the ESP32. The fix also needed a through-hole resistor from a capacitor pad to an empty pad on the board, which somehow made a solid connection.

The screen works and shows cards sent over Wi-Fi from my laptop. The speaker doesn't, because of a routing mistake I should have caught in the datasheet. I also got pitch, roll, throttle and arm working from the radio.
