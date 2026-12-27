---
title: Single-board NV magnetometer
summary: The microwave side of a diamond magnetic-field sensor, moved from a lab bench to one circuit board.
status: Antenna simulated and board in design. Accepted for SPIE Photonics West 2027.
year: June 2026 to present
order: 13
band: "#2fcf9c"
still: /posters/antenna.webp
angles:
  electrical: A planar ring antenna and matching network at 2.87 GHz, designed in HFSS and laid out in Altium.
facts:
  - { label: Antenna, value: Planar microstrip ring }
  - { label: Simulated match, value: S11 of −47.9 dB at 2.872 GHz }
  - { label: Tools, value: "Ansys HFSS, Altium" }
---
Nitrogen-vacancy centres in diamond change how brightly they glow when driven at about 2.87 GHz, and the exact frequency shifts with magnetic field. Find the two dips and you have the field. The usual setup fills an optical table.

## My part

I designed the RF part of a single-board version. The ring antenna surrounds the diamond so the field across it stays even, and an L-network matches it to the source.

The return loss is a simulated figure. Measuring it on a real board comes next.
