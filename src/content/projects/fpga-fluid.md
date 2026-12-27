---
title: FPGA fluid
summary: Water on an 8 by 8 LED grid that runs downhill when you tilt it, computed entirely in SystemVerilog.
status: Passes 69 checks in simulation. Running it on the DE10-Lite board is next.
year: February 2026
order: 7
team: A hackathon team at IC Hacks 2026
scene: matrix
band: "#ff2f3a"
still: /posters/matrix.webp
angles:
  electrical: 112 flows between 64 cells, all computed in one clock cycle, with SPI drivers for the accelerometer and the LED matrix.
  embedded: Hardware description instead of firmware. A full physics step takes three clock cycles, with no processor.
  robotics: Accelerometer in, physics in hardware, LEDs out, with a fixed delay every time.
  software: A cellular automaton in SystemVerilog, checked by five test suites and ported line for line to this page.
facts:
  - { label: Language, value: SystemVerilog }
  - { label: Physics step, value: 3 clock cycles }
  - { label: Verification, value: "5 test suites, 69 checks" }
  - { label: Target, value: "DE10-Lite, MAX7219 LED matrix" }
---
Each LED is a cell holding an amount of water. On every step, water moves to a neighbour in proportion to the height difference plus the tilt.

## All at once

A processor would visit the 64 cells in turn. Here all 112 flows between neighbours are computed in one clock cycle, and all 64 heights change in the next. A step runs 60 times a second and the rest of the time the logic is idle.

## Never losing a drop

A cell can send at most a quarter of its water to each of its four neighbours, so it can't go below zero. Every flow is taken from one cell and added to another, so the total never changes. The number on the cover is that total, live.

This page runs the same integer arithmetic as the hardware, with the tilt exaggerated eight times so that the pool stays deep enough to light the LEDs.
