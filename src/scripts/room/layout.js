// Where everything in the room is, in millimetres. Zero is the middle of the table top; z points out of the back wall.
// The light maps in public/room/light are computed for this layout: after moving anything here, run tools/room again.
export const WALL = -478;
export const BOARD = -446; // front face of the pegboards
export const LEFT = -1600; // side walls
export const RIGHT = 1730;
export const FLOOR = -755;
export const CEILING = 1720;
export const DESK = { x: -110, z: -28, w: 2420, d: 880, t: 36 };
export const CORNER = { x: 1418, z: -200, w: 560, d: 540, y: -70 };
export const PRINTER = { x: 1410, z: -212, turn: -0.42 };
export const TOOLS = [-240, 700]; // centre of the narrow board; the wide one is 470 mm to its left
export const BADGES = [230, 700];
export const CLOCK = { y: 660, z: 80 };
export const SIGN = [-980, 1052];
export const SHELF = { x: 1190, y: 700, w: 860 };
export const LAMP = [-1240, 0, -330];
export const LAMP_HEAD = [124, 505, 172]; // from the foot of the lamp
export const MONITOR = { x: 660, z: -235, turn: -0.1 };
export const BINS = [-1000, 0, -375];
export const ARENA = { x: -640, z: 1010, r: 385, h: 22 }; // the sumo ring, on the floor
export const SAND = { x: 420, z: 960, w: 880, d: 620, h: 130, fill: 78 }; // Bawlie's sand pit, on the floor
