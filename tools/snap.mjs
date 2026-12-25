// Development: node tools/snap.mjs OUT.png 'who=hanzo&...' [WxH]  - pictures of the viewer.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), types = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const jobs = []; for (let i = 2; i < process.argv.length; i += 3) jobs.push(process.argv.slice(i, i + 3));
await Promise.all(jobs.map(async ([out, query, size]) => { const [w, h] = (size || '900x900').split('x').map(Number); const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|deprecat/.test(m.text()) && console.log(m.text().slice(0, 900))); p.on('pageerror', (e) => { console.log('ERR', e.message, (e.stack || '').split('\n')[1]); p.evaluate(() => { document.title = 'ready'; }).catch(() => {}); }); await p.goto(`http://localhost:${srv.address().port}/tools/${/^\w+:/.test(query) ? query.split(":")[0] : "view"}.html?${query.replace(/^\w+:/, "")}`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 110000 }).catch(() => console.log('timeout')); console.log(out, await p.evaluate(() => window.tris)); await p.screenshot({ path: out }); }));
await b.close(); srv.close();
