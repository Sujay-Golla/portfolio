// Where the GitHub token is kept: this tab, or this browser if you asked to stay signed in.
const KEY = 'site-token';
const each = (f) => [sessionStorage, localStorage].map((s) => { try { return f(s); } catch { return null; } });
export const token = {
  get: () => each((s) => s.getItem(KEY)).find(Boolean) ?? null,
  set: (value, stay) => { token.clear(); (stay ? localStorage : sessionStorage).setItem(KEY, value); },
  clear: () => { each((s) => s.removeItem(KEY)); each((s) => s.removeItem('editing')); },
};
