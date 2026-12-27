---
title: DUM-E
summary: A five-axis robot arm built to 3D print, so a part can be printed onto a surface from any direction.
status: Shown moving at Open Sauce 2026. The elbow drive and printing are next.
year: July 2025 to present
order: 1
team: Parth Bhasin
scene: dume
band: "#4f7dff"
cover: /media/dume-opensauce-poster.webp
angles:
  robotics: Five joints, stepper gearboxes from 14:1 to 51:1, belt drives and Marlin rewritten to think in joint angles.
  electrical: Five steppers on TMC2209 drivers, a 24 V supply and shielded motor wiring through a moving arm.
  embedded: Marlin changed so that G-code moves joints in degrees, with its own limits, feed rates and steps per degree.
  software: A kinematic model of a five-axis arm, with a custom articulated mode added to Marlin.
facts:
  - { label: Controller, value: MKS Robin Nano V3.1 with TMC2209 drivers }
  - { label: Motors, value: "NEMA 17 with 14:1, 19:1 and 51:1 gearboxes, two NEMA 23" }
  - { label: Firmware, value: Marlin 2.1 with a custom articulated-arm mode }
  - { label: Structure, value: "Printed PLA, designed in Onshape" }
  - { label: Parts cost, value: US$354 }
links:
  - { label: Code and CAD, url: "https://github.com/ParthB21/DUM-E-Printer" }
---
Most printers move a nozzle in three straight directions above a flat bed. An arm can come at a part from the side, or print on something that already exists. Parth and I started drawing one in July 2025, when we were both new to hardware.

![DUM-E moving at our Open Sauce table](/media/dume-opensauce.mp4 "Open Sauce 2026, San Francisco. We held endpoint positioning to under a centimetre in the live demo.")

## Choosing the motors

I estimated the length and mass of each link, worked out the holding torque at every joint, and picked gearboxes from there. The shoulder carries the whole arm, so it gets the tallest reduction. Each gearbox also adds backlash, and backlash near the base is multiplied by the length of the arm. After a design review we took the gearboxes out of the wrist and used two direct NEMA 23 motors.

![Exploded view of the motors and bearings](/media/dume-exploded.webp "Every motor, bearing and printed part in the assembly") ![Wiring from the control board to five steppers, extruder, supply and screen](/media/dume-wiring.webp "Wiring for the control board, motors, extruder and screen")

## Teaching Marlin about joints

Marlin expects millimetres on straight axes. Our build adds an articulated-arm mode where a move is a set of joint angles. X turns the base, Z the shoulder, Y the wrist pitch and A the wrist roll. Steps per degree come from the gear ratios, and each joint has its own feed rate and soft limits.

| Joint | Axis | Steps per degree | Limit |
| --- | --- | --- | --- |
| Base | X | 124.44 | ±180° |
| Shoulder | Z | 453.33 | ±90° |
| Wrist pitch | Y | 8.89 | ±90° |
| Wrist roll | A | 8.89 | |

These come from the gear ratios alone. Measuring them on the arm is still to do.

## What went wrong

The first pulleys were the wrong size. One motor's wires came out of the side when the part had a hole at the back, so we cut a new hole with a heated knife. The printed belt teeth weren't precise enough to hold the belt.

## Next

The elbow needs its own driver output and a firmware axis. After that comes the inverse kinematics on the controller, so that an ordinary sliced file can run. The model on this page already solves it in the browser with damped least squares. Its print preview shows what we're working toward.
