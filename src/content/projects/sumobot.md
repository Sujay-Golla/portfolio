---
title: Angry Ramming Bot
summary: A sumo robot that took third place in the 2025-26 UofT SUMOBOTS competition.
status: Finished. Third place.
year: 2025 to 2026
order: 9
team: Brandon Chau, Frank Huang and Jodie Tan
scene: sumo
band: "#a9bedd"
cover: /media/sumobot-poster.webp
angles:
  robotics: Find the other robot, get under it, and stay inside the ring.
---
Two robots start in a ring and the first one out loses. The front of our chassis is a low wedge, meant to lift the other robot's wheels in a head-on hit.

![A match from the competition](/media/sumobot.mp4 "One of our matches")

## The whole strategy

Turn a little, look, turn again. When the ultrasonic sensor sees something closer than 10 cm, push at full power for a second. When the sensor underneath finds the white edge, stop, back up and turn away.

The ring here runs those same rules in a simple simulation.
