---
title: Voxcam
summary: Walk around an object with a phone and get a closed 3D mesh you can measure.
status: Working pipeline, still being improved.
year: January 2026 to present
order: 14
band: "#7fa6ff"
still: /posters/voxcam.webp
angles:
  software: Video to a watertight mesh with MASt3R and Open3D, with no camera calibration needed.
  robotics: Dense 3D reconstruction from ordinary video, with no calibration target.
facts:
  - { label: From 20 frames, value: "2.44 million points, 414,000 triangles" }
  - { label: Tools, value: "PyTorch, MASt3R, Open3D, trimesh" }
links:
  - { label: Repository, url: "https://github.com/JolieeZhuu/voxcam" }
---
Volume is easy to compute from a closed mesh and impossible from one with holes. My first version used COLMAP and often left gaps.

## From video to surface

This version uses MASt3R to predict dense points from pairs of frames, aligns all the cameras together, throws away low-confidence points and fuses the rest into a signed distance field. The surface of that field is closed by construction.
