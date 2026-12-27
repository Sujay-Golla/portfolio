// A small GitHub client. GitHub decides who can write: without push access every save is refused.
export function github({ owner, name, branch }, token) {
  const repo = `/repos/${owner}/${name}`;
  async function call(path, method = 'GET', body) {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
      body: body && JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const detail = (await res.json().catch(() => ({}))).message ?? '';
    const why = { 401: 'GitHub did not accept this token. It may have expired.', 403: 'This token is not allowed to do that. It needs Contents: Read and write.', 404: `GitHub can't find ${owner}/${name} with this token.`, 409: 'The repository changed while you were saving. Try again.', 422: 'The repository changed while you were saving. Try again.' }[res.status];
    throw new Error(why ?? `GitHub answered ${res.status}. ${detail}`);
  }
  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  return {
    async signIn() {
      const [user, info] = await Promise.all([call('/user'), call(repo)]);
      if (user.login.toLowerCase() !== owner.toLowerCase()) throw new Error(`Signed in as ${user.login}, but this site belongs to ${owner}.`);
      if (!info.permissions?.push) throw new Error('This token can read the repository but not write to it.');
      return user.login;
    },
    async list() {
      const { tree } = await call(`${repo}/git/trees/${branch}?recursive=1`);
      return tree.filter((f) => /^src\/content\/(projects|devlog)\/[^/]+\.md$/.test(f.path));
    },
    read: async (file) => decode((await call(`${repo}/git/blobs/${file.sha}`)).content),
    /** Saves all files in one commit. `files` is [{ path, text }] or [{ path, base64 }]. */
    async save(files, message) {
      const head = (await call(`${repo}/git/ref/heads/${branch}`)).object.sha;
      const base = (await call(`${repo}/git/commits/${head}`)).tree.sha;
      const tree = await Promise.all(files.map(async (f) => {
        const blob = await call(`${repo}/git/blobs`, 'POST', f.base64 ? { content: f.base64, encoding: 'base64' } : { content: f.text, encoding: 'utf-8' });
        return { path: f.path, mode: '100644', type: 'blob', sha: blob.sha };
      }));
      const made = await call(`${repo}/git/trees`, 'POST', { base_tree: base, tree });
      const commit = await call(`${repo}/git/commits`, 'POST', { message, tree: made.sha, parents: [head] });
      await call(`${repo}/git/refs/heads/${branch}`, 'PATCH', { sha: commit.sha, force: false });
      return commit.sha;
    },
  };
}
