// npm run new devlog "Title"   or   npm run new ship "Title"   or   npm run new project "Title"
import { existsSync, writeFileSync } from 'node:fs';
import { slugify, devlogFile, projectFile } from '../src/scripts/admin/content.js';

const [kind, ...words] = process.argv.slice(2);
const title = words.join(' ').trim();
if (!['devlog', 'ship', 'project'].includes(kind) || !title) {
  console.error('Usage: npm run new devlog|ship|project "Title"');
  process.exit(1);
}
const d = new Date();
const date = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const path = kind === 'project' ? `src/content/projects/${slugify(title)}.md` : `src/content/devlog/${date}-${slugify(title)}.md`;
if (existsSync(path)) {
  console.error(`${path} already exists.`);
  process.exit(1);
}
// New files start hidden. Remove the draft line to publish.
writeFileSync(path, kind === 'project'
  ? projectFile({ title, summary: 'One sentence.', status: 'What works today, and what is next.', year: `${d.getFullYear()} to present`, body: 'Write-up goes here.', draft: true })
  : devlogFile({ title, date, kind, body: 'What happened?', draft: true }));
console.log(`Created ${path}`);
