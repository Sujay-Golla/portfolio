---
title: SendIt
summary: A line-following robot with a claw, built for the UTRAHacks obstacle course.
status: Hardware finished. The software was still being tuned when the event ended.
year: "2026"
order: 12
team: Anastasia, Jiyoo, Jolie, Kole and Krystana
cover: /media/sendit-side.webp
coverAlt: The SendIt robot on the course, with its breadboard, claw and yellow wheels
band: "#e0a24a"
angles:
  robotics: PID line following, obstacle sensing and a two-servo claw on an Arduino Uno.
  embedded: PID steering from two infrared sensors on an Arduino Uno, with color and ultrasonic sensing in the same loop.
links:
  - { label: Repository, url: "https://github.com/JolieeZhuu/send-it-utra" }
---
Everyone had the same kit and one weekend. The robot had to follow a line, get around obstacles and carry small boxes.

![The robot from above](/media/sendit-robot.webp)

## The course

A black line splits in two. The red loop has two obstacles in the way, and the green branch leads to a target with a ball in the middle. Both have a box to pick up and drop off.

This drawing follows the organisers' plan. The robot on it is animated, not a recorded run.

## Steering by color

The color sensor reads how much red and green comes back from the floor. The further that is from the line's own color, the harder the robot steers back. An ultrasonic sensor watches for obstacles, and two servos work the claw.
