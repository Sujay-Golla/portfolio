---
title: Koganeee
summary: A flying assistant for my room, based on a character from Jujutsu Kaisen. You talk to it and it answers on a screen it carries.
status: Radio flight tests are complete. The shell, electronics and voice work, and a steady hover is next.
year: June 2026 to present
order: 2
scene: koganeee
band: "#2fa3f0"
cover: /media/koganeee-front.webp
angles:
  robotics: A quadcopter inside a printed shell, with a room-mounted camera and radar system that works out where it and you are.
  electrical: A 4S quadcopter around a flight controller I designed, with a screen, microphone and Wi-Fi on the same board.
  embedded: iNAV on an STM32F722 for flight, ESP-IDF on an ESP32-S3 for everything else, and MAVLink between them.
  software: Two webcams and a radar, YOLOv8 tracking, a floor homography and a Kalman filter that map the room it will fly in.
facts:
  - { label: Flight, value: "STM32F722, iNAV 9.1, DShot300, ExpressLRS radio" }
  - { label: Companion, value: "ESP32-S3, ESP-IDF 6.1, MAVLink over UART" }
  - { label: Power, value: "1100 mAh 4S pack, 45 A four-in-one ESC, 1303 5500 KV motors" }
  - { label: Room sensing, value: "Two webcams, LD2450 24 GHz radar, YOLOv8" }
  - { label: Software tests, value: 741 passing }
  - { label: Parts cost, value: US$540 }
links:
  - { label: Demo video, url: "https://youtu.be/gkjLtGN1tb8" }
  - { label: "Code, CAD and board files", url: "https://github.com/Sujay-Golla/koganeee" }
---
When I'm soldering, my hands are full and my laptop is across the room. I wanted something I could call over that would show me a page and leave again.

![The finished shell from the front](/media/koganeee-front.webp "The printed shell") ![The shell opened to show the screen](/media/koganeee-open.webp "The lower body drops to show the screen") ![The drone that sits inside](/media/koganeee-drone.webp "The drone that sits between the two halves")

## Two processors

The STM32 only flies. It runs iNAV on a custom target, reads the gyro over SPI and drives the ESC. The ESP32-S3 handles Wi-Fi, the screen and the microphone, and passes commands across as MAVLink. If the assistant crashes, the flight loop doesn't notice. Both are on [the flight controller I designed](/projects/flight-controller/).

## Knowing where things are

Two webcams watch the room at 15 frames per second. YOLOv8 finds people and objects, a floor homography turns pixels into positions, and an LD2450 radar gives a second opinion. A Kalman filter joins them. This runs in a dashboard on my laptop today, and the drone doesn't act on it yet.

## Voice

"Kogane" wakes it. Speech recognition and the voice run locally with Vosk and Kokoro. Weather and task cards go over Wi-Fi to the display.

![The screen showing a card sent over Wi-Fi](/media/koganeee-screen.webp "First cards on the display") ![Radio transmitter controlling the drone](/media/koganeee-radio.webp "Radio channels showing up in the configurator")

## The first flight

It armed, the motors spun up, and it barely lifted. I had left the bottom half of the shell on, which blocks the air the propellers push down. The radio flight tests are done now. The next version needs a lighter shell with a clear path for that air, then failsafe checks and hover tuning. The mechanism that lowers the screen is also still to be designed.
