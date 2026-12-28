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
    /** Every file on the branch: path to version. */
    async files(at = branch) {
      const { tree } = await call(`${repo}/git/trees/${at}?recursive=1`);
      return new Map(tree.filter((f) => f.type === 'blob').map((f) => [f.path, f.sha]));
    },
    read: async (sha) => decode((await call(`${repo}/git/blobs/${sha}`)).content),
    /** Saves all files in one commit and returns their new versions. `files` is [{ path, text }] or [{ path, base64 }].
     *  `known` is the version of each file you started from. If one has changed since, nothing is saved. */
    async save(files, message, known = {}) {
      const head = (await call(`${repo}/git/ref/heads/${branch}`)).object.sha;
      const now = await this.files(head);
      for (const [path, sha] of Object.entries(known)) if ((now.get(path) ?? null) !== sha) throw new Error('This page was changed somewhere else since you opened it, so nothing was published. Copy the text you want to keep, reload the page and put it back in.');
      const base = (await call(`${repo}/git/commits/${head}`)).tree.sha;
      const tree = await Promise.all(files.map(async (f) => {
        const blob = await call(`${repo}/git/blobs`, 'POST', f.base64 ? { content: f.base64, encoding: 'base64' } : { content: f.text, encoding: 'utf-8' });
        return { path: f.path, mode: '100644', type: 'blob', sha: blob.sha };
      }));
      const made = await call(`${repo}/git/trees`, 'POST', { base_tree: base, tree });
      const commit = await call(`${repo}/git/commits`, 'POST', { message, tree: made.sha, parents: [head] });
      await call(`${repo}/git/refs/heads/${branch}`, 'PATCH', { sha: commit.sha, force: false });
      return Object.fromEntries(tree.map((f) => [f.path, f.sha]));
    },
  };
}
