---
title: Gift of Time
summary: A clock made of 24 small clocks. Their 48 hands turn together to draw the time.
status: Printed, with the servos going in now. The firmware's animation and sound modes are still being written.
year: July 2025 to present
order: 4
scene: clock
band: "#ffb35c"
cover: /media/clock-cad2.webp
coverAlt: CAD render of the clock
angles:
  robotics: 48 servos moving as one, each hand taking the shortest way to its next angle.
  electrical: 48 servos on three PWM drivers sharing one I2C bus, plus a real-time clock, touch screen and I2S amplifier.
  embedded: An ESP32 that turns the time into 48 hand angles and sends them to three PWM drivers over I2C.
  software: A choreography problem. Every digit is six clocks, and 48 hands have to get there together.
facts:
  - { label: Motion, value: "48 servos on three PCA9685 drivers" }
  - { label: Controller, value: "Arduino Nano ESP32, DS3231 clock" }
  - { label: Interface, value: "ILI9341 touch screen, MAX98357 speaker amp" }
  - { label: Structure, value: "Four printed sections on a wood back" }
  - { label: Parts cost, value: US$109 }
links:
  - { label: "Code, CAD and schematic", url: "https://github.com/Sujay-Golla/Gift-Of-Time" }
---
I've wanted one of these since I first saw *A Million Times* by Humans since 1982. The clock above is my CAD, showing your local time. Move your cursor over it and the nearest hands will point at you.

## How a digit works

Each digit is two clocks wide and three tall. A hand can only point, so a corner is one hand up and one hand across, and a blank clock folds both hands to the same diagonal. When the minute changes, each hand takes the shorter way round.

## Making it printable

The face is about 80 cm wide, far bigger than a printer bed. I split it into four sections that screw together, with the frame printed as mirrored pieces around them. Behind each dial, two servos drive the two hands through small gears.

![CAD of the whole clock](/media/clock-cad2.webp "The assembled design") ![Schematic](/media/clock-wiring.webp "Schematic: three servo drivers, clock, screen and amplifier") ![The printed dials on my table with two blue servos in each](/media/clock-build.webp "December 2026: printed sections with the servos going in")

## Next

Finish fitting the servos, wire the first driver, and calibrate each servo, since cheap ones don't agree on where zero is. The wave and sound modes on this page are the behaviour I'm writing the firmware for.
