---
title: PathoQuery
summary: Ask about a viral disease and see where it goes in the body, stage by stage, on a 3D model.
status: Working prototype, March 2026.
year: March 2026
order: 16
team: Declan, Navneet and Jolie
band: "#e0467f"
still: /posters/organs.webp
angles:
  software: Retrieval over 510 PubMed Central entries, checked against 39 anatomical targets before anything is drawn.
facts:
  - { label: Coverage, value: "51 viruses in 7 categories" }
  - { label: Stack, value: "React, three.js, Flask, IBM watsonx.ai" }
links:
  - { label: Repository, url: "https://github.com/declanwhchan/PathoQuery" }
---
A language model answers from research papers it has been given, and the answer drives a 3D body. The hard part was trust. The model might name an organ we can't show, or call it something else.

## The list it has to match

Every response is checked against these 39 targets before anything reaches the screen.
