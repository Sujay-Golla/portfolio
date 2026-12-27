---
title: Remote camera lever
summary: A powered GoPro mount you aim from across the room, with haptic feedback in the controller.
status: Finished course prototype.
year: "2026"
order: 10
team: Julia Gadsdon, Alina Zheng and Echo Zhu
video: /media/praxis-lever.mp4
videoAlt: A camera mount on a stand tilting as someone turns dials on a control box
cover: /media/praxis-lever-poster.webp
band: "#8fb4e6"
angles:
  robotics: Remote control of a camera arm where you can feel what it's doing.
links:
  - { label: Repository, url: "https://github.com/Sujay-Golla/praxis_showcase" }
---
We built this in Praxis II, the design course in Engineering Science. It tilts a GoPro on a stand from a small control box, and the controller gives haptic feedback, so you can tell what the arm is doing by feel.

## The control box

A NodeMCU reads eight push switches. Two lights show power and the wireless link. This is the board file from our repository.

![Circuit board with a NodeMCU socket, eight switches and two indicator lights](/media/lever-board.svg)
