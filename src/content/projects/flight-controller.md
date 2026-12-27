---
title: Koganeee flight controller
short: the board
summary: A four-layer board with an STM32F722 for flight and an ESP32-S3 for Wi-Fi, camera, screen and sound.
status: Revision A is assembled and running after rework. Revision B is being planned.
year: June 2026 to present
order: 3
scene: fc
band: "#2fc98a"
cover: /media/fc-assembled.webp
angles:
  electrical: Four layers, two processors, 4S battery input, two buck converters and an RF module on 66 by 71 mm. I designed it, soldered it and found its faults.
  embedded: My own STM32F722 and ESP32-S3 board. I brought it up over UART, set up its iNAV target and reworked it until both chips booted.
  robotics: The board that flies Koganeee, with an IMU, height sensor, ESC output and a Wi-Fi companion processor.
facts:
  - { label: Size, value: "66 by 71 mm, 4 layers" }
  - { label: Routing, value: "1,516 track segments, 352 vias" }
  - { label: Processors, value: "STM32F722RET6, ESP32-S3-WROOM-1" }
  - { label: Sensors, value: "ICM-45686 IMU, VL53L1X height" }
  - { label: Power, value: "4S input, two LMR51430 bucks, three LDOs" }
  - { label: Tools, value: "KiCad, JLCPCB assembly, hand rework" }
links:
  - { label: Board files, url: "https://github.com/Sujay-Golla/koganeee/tree/main/pcb" }
---
I wanted one board that could fly a drone and run a voice assistant without either job disturbing the other. The two processors share one UART and otherwise stay out of each other's way.

![Two assembled boards](/media/fc-pair.webp "Two boards back from assembly, with the connectors soldered by hand")

## Bring-up

The STM32 side came up first. One motor didn't spin because its pin was mapped to the wrong timer channel. The ESP32 took much longer. Its boot pin was pulled the wrong way, so it only started while I held a button down. I removed the resistor and soldered a through-hole one from a capacitor pad to a bare pad to pull it up.

![Bare ESP32 footprint after removing the module](/media/fc-reflow.webp "Footprint after lifting a damaged ESP32 module") ![New module with a USB breakout soldered on](/media/fc-usb.webp "New module, with USB soldered straight to its pins") ![Solder shorts near the serial pins](/media/fc-shorts.webp "The shorts I had to clear")

## What changes in revision B

| Found on revision A | Fix |
| --- | --- |
| Boot pin pulled low, enable pin floating | Proper pull-ups, a boot button and reset timing |
| Input fuse rated 16 V, but a full 4S high-voltage pack reaches 17.4 V | Re-rate the whole power path, with transients |
| Reverse-protection MOSFET can see more than its ±8 V gate rating | New part with a gate clamp |
| Speaker amplifier held in shutdown | Correct the enable and channel-select circuit |
| Battery voltage never reaches the ADC | Scaled, filtered divider and a test point |
| No route from the ESP32's USB pins | Connector with ESD protection |
| Connector family didn't match the ESC and sensors | Choose the mating parts first, then label pin 1 |

I calculated the fuse and MOSFET problems from the datasheets after the board was built. They're the ones I'd want to catch before ordering next time.
