// High is the 3D room. Low is a plain page of pictures. Page.astro puts the class `simple` on the page before anything
// is drawn; this only remembers the visitor's choice.
/** True on the plain page: no 3D, and nothing moves by itself. */
export const simple = document.documentElement.classList.contains('simple');
export const quality = {
  /** Whether to load the larger pictures. */
  fine: !matchMedia('(pointer: coarse)').matches,
  /** Set for weak graphics cards, which take pictures at a slant less sharply. */
  lean: false,
  set(v) { try { localStorage.setItem('graphics', v); sessionStorage.removeItem('3d'); localStorage.removeItem('room-slow'); } catch { /* private window */ } },
};
