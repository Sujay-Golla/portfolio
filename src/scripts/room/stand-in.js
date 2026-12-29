// Upright phones take a while to get the room going, and can run out of memory for it. Until it moves, and again if the browser
// drops it or it turns out too slow, a picture of each project stands in and zooms in as the page is scrolled. tools/room/stills.mjs makes the pictures.
import { asset } from '../math.js';

export function standIn(after) {
  if (!matchMedia('(max-width: 900px) and (max-aspect-ratio: 1/1)').matches) return { show() {}, clear() {} };
  const layer = document.createElement('div');
  layer.className = 'stand-in';
  after.after(layer);
  const made = new Map();
  let now = 'hero';
  const turn = () => {
    for (const [id, img] of made) img.classList.toggle('on', id === now && img.complete);
    after.classList.toggle('past', !!made.get(now)?.complete);
  };
  return {
    show(id) {
      if (id === now) return;
      now = id;
      if (id !== 'hero' && !made.has(id)) {
        const img = new Image();
        img.alt = '';
        img.onload = () => { img.offsetWidth; turn(); }; // reading the width lets it fade in from the start
        img.src = asset(`room/still/${id}.webp`);
        made.set(id, img);
        layer.append(img);
      }
      turn();
    },
    clear() { layer.replaceChildren(); made.clear(); now = 'hero'; turn(); },
  };
}
