// The pictures of the chapter list, web/img/chapters/N.webp: a moment from each
// fight. node tools/chapters.mjs [from] [to]. Needs Playwright and Python's Pillow.
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const root = path.resolve(import.meta.dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chap-')), [a = 1, b = 40] = process.argv.slice(2).map(Number); const HOW = { 2: 'ev=hit', 7: 't=6', 9: 't=10', 10: 't=4', 18: 't=5', 20: 't=4', 30: 't=5', 40: 't=3' };
for (let i = a; i <= b; i += 4) { const g = []; for (let n = i; n < Math.min(i + 4, b + 1); n++) g.push(n); execFileSync('node', [path.join(root, 'tools/snap.mjs'), ...g.flatMap((n) => [`${tmp}/${n}.png`, `fight:n=${n}&t=5&q=medium&${HOW[n] || ''}`, '640x360'])], { stdio: 'inherit' }); execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nfor n in sys.argv[3:]: Image.open(f"{sys.argv[1]}/{n}.png").convert("RGB").resize((480,270),Image.LANCZOS).save(f"{sys.argv[2]}/{n}.webp",quality=80,method=6)', tmp, path.join(root, 'web/img/chapters'), ...g.map(String)]); }
fs.rmSync(tmp, { recursive: true });
