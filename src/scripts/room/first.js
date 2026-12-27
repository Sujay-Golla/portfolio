// What the room needs before it can be drawn. The page starts these downloads before the room's code has even arrived.
export const GROUPS = ['lamp', 'room', 'strip'];
export const SURFACES = ['oak', 'walnut', 'plaster', 'carpet'];
/** Light maps come in three sizes: `small` for the first picture, plain for phones, `fine` for everyone else. */
export const LIGHT = (part, group, size = '') => `room/light/${size && part !== 'probe' ? `${size}/` : ''}${part}-${group}.webp`;
export const FIRST = [
  'models/room.glb', 'room/light/light.json',
  ...['solid', 'flat', 'probe'].flatMap((o) => GROUPS.map((g) => LIGHT(o, g, 'small'))),
  ...SURFACES.map((n) => `room/surface/${n}.webp`),
];
/** The projects, wanted right after it. */
export const SOON = ['dume', 'kogshell', 'kogdrone', 'benchy', 'hands', 'fc', 'boxing', 'sumo'].map((n) => `models/${n}.glb`).concat('data/benchy.json', 'data/maglev.json');
