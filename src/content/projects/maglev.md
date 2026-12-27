---
title: 2D MagLev tiles
summary: Square tiles of coils that float a small magnet mover and carry it from one tile to the next.
status: Simulated and being designed. We plan to build the first tiles from February 2027.
year: October 2026 to present
order: 5
team: IEEE University of Toronto design team, which I lead
scene: maglev
band: "#ff8a4a"
angles:
  robotics: A mover with no wheels, belts or bearings. Closed-loop coil currents hold it up and steer it across tiles.
  electrical: 16 coils per tile, up to 3 A each. I size the windings, magnets and drive so that the coils don't overheat.
  embedded: Every coil needs its own current, updated as the mover travels, with control handed from one tile to the next.
  software: A simulator in Python that solves the coil currents for a floating magnet array, checked against four published papers.
facts:
  - { label: Mover, value: "4 by 4 magnets, 70.5 g" }
  - { label: Tile, value: "16 coils, 109 mm square" }
  - { label: Air gap, value: 2.5 mm }
  - { label: Tools, value: "Python, NumPy, SciPy, Magpylib" }
links:
  - { label: Simulator, url: "https://github.com/Sujay-Golla/IEEE-MagLev" }
---
The animation is a real run of our simulator: 6.2 seconds across nine tiles, slowed down. Orange and blue show which way current flows in each coil, and how much. The mover is drawn 4 mm higher than it flies so that you can see the gap. It stays within half a millimetre of its path, and control passes between tiles eight times.

## Checking the simulator first

Before trusting it with our own design, I reproduced published machines. For Jansen's 2008 planar actuator it gives 49 W to hover against the paper's 50 W, and 247 W against 278 W while accelerating. I ran the same kind of check against Berkelman (2013), Kuijpers (2023) and Kruhn (2010).

## Heat sets the limit

I searched 96 combinations of coil, magnet and spacing. One met every requirement. It hovers on 2.9 W on average with 3.1 times the lift it needs, and its coils settle near 78 °C. Lift was easy to find. Keeping the coils cool ruled out nearly everything else.

Those figures use estimated prices and cooling, so they need checking on real coils before I rely on them.

## Next

The design freezes at the end of January 2027 and the build runs from February to April. The tiles are modular, so power and signals have to pass from each one to the next.
