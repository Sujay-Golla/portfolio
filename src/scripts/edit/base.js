// The folder the site is served from, such as /portfolio. Added to on-site addresses when shown, taken off when saved.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const url = (p) => (/^\/(?!\/)/.test(p) ? base + p : p);
url.off = (p) => (base && p.startsWith(`${base}/`) ? p.slice(base.length) : p);
