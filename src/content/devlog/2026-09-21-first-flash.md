---
title: "The ESP32 finally flashes"
date: 2026-09-21
project: flight-controller
kind: devlog
hours: 5
images:
  - { src: /media/fc-uart.webp, alt: "The flight controller connected over USB" }
---
I gave up on the TTL connector and tried a USB breakout, which didn't work either. Then I retried UART and it did.

The enable pin needed a resistor, so I got one from MyFab at UofT and soldered it on. After many hours of holding down two buttons, it flashed.
