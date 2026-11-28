import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const sourceMd = path.join(projectRoot, 'ConferenceTimeline.md');
const publicDir = path.join(projectRoot, 'public');
const targetMd = path.join(publicDir, 'ConferenceTimeline.md');

if (!fs.existsSync(sourceMd)) {
  console.error(`Missing source Markdown file at ${sourceMd}`);
  process.exit(1);
}

fs.mkdirSync(publicDir, { recursive: true });
fs.copyFileSync(sourceMd, targetMd);
console.log(`Synced ConferenceTimeline.md -> public/ConferenceTimeline.md`);
