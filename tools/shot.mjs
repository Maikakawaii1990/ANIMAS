// Uso: node tools/shot.mjs <nombre> "<query>" [ancho] [alto] [esperaMs]
// Ej.: node tools/shot.mjs salon "shot=1&cam=2,0,3,0.5,-0.1&lights=on"
//      node tools/shot.mjs menu ""          (sin shot=1 => captura el menú principal)
// Arranca un servidor Vite propio en un puerto libre, abre Chrome sin interfaz (GPU por ANGLE) y guarda shots/<nombre>.png.
// También vuelca a shots/<nombre>.log los mensajes de consola y errores.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const [name = 'shot', query = 'shot=1', w = '1600', h = '900', wait = '3500'] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const server = await createServer({ root, logLevel: 'silent', server: { port: 0, strictPort: false } });
await server.listen();
const port = server.httpServer.address().port;
const chromePaths = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
const executablePath = chromePaths.find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack || e}`));
await page.goto(`http://localhost:${port}/?${query}`, { waitUntil: 'load' });
try { await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }); } catch { logs.push('[shot] TIMEOUT esperando window.__ready'); }
await page.waitForTimeout(+wait);
fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
const out = path.join(root, 'shots', `${name}.png`);
await page.screenshot({ path: out });
const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r((n * 1000) / (performance.now() - t0)); }; requestAnimationFrame(f); }));
logs.push(`[shot] fps≈${fps.toFixed(1)}`);
fs.writeFileSync(path.join(root, 'shots', `${name}.log`), logs.join('\n'));
console.log(out); console.log(logs.filter((l) => /error|warn|TIMEOUT|fps/i.test(l)).slice(0, 30).join('\n'));
await browser.close(); await server.close();
