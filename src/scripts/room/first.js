// What the room needs before it can be drawn. The page starts these downloads before the room's code has even arrived.
export const GROUPS = ['lamp', 'room', 'strip'];
export const SURFACES = ['oak', 'walnut', 'plaster', 'carpet'];
/** Wood and plaster start with a small picture too. */
export const SURFACE = (n) => `room/surface/${n === 'carpet' ? '' : 'small/'}${n}.webp`;
/** Light maps come in three sizes: `small` for the first picture, plain for phones, `fine` for everyone else. */
export const LIGHT = (part, group, size = '') => `room/light/${size ? `${size}/` : ''}${part}-${group}.webp`;
export const REFLECTIONS = 'room/light/cubes.webp';
export const FIRST = [
  'models/room.glb', 'room/light/light.json', REFLECTIONS,
  ...['solid', 'flat'].flatMap((o) => GROUPS.map((g) => LIGHT(o, g, 'small'))),
  ...SURFACES.map(SURFACE),
];
/** The projects, wanted right after it. */
export const SOON = ['dume', 'kogshell', 'kogdrone', 'benchy', 'hands', 'fc', 'boxing', 'sumo'].map((n) => `models/${n}.glb`).concat(
  'data/benchy.json', 'data/maglev.json', 'pcb/small/top.webp', 'pcb/small/top-m.webp',
  ['case', 'scissors', 'stripper', 'crimper', 'hammer', 'bank', 'clutter', 'mini', 'mini-back', 'nasa', 'sujayg', 'htn', 'lanyards', 'opensauce', 'opensauce-back'].map((n) => `room/${n}.webp`),
);
