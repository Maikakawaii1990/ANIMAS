// Composición a ciegas lado a lado.
// node tools/compare.mjs <salida.png> <imgPropia> <imgReferencia> [clave]
//   Coloca las dos imágenes en orden aleatorio como "A" y "B" (mismo tamaño, recorte 16:9) y guarda
//   la correspondencia en shots/blind/_clave.json (los revisores NO deben leerlo).
// node tools/compare.mjs --sheet <salida.png> <img1> <img2> ...   (hoja de contactos con índices)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const b64 = (p) => `data:image/${p.endsWith('.png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(p).toString('base64')}`;
const browser = await chromium.launch({ executablePath: exe, headless: true });
let html, size;
if (args[0] === '--sheet') {
  const [, out, ...imgs] = args;
  const cols = 4, w = 480, h = 270;
  html = `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:4px">${imgs.map((p, i) => `<div style="position:relative;width:${w}px;height:${h}px"><img src="${b64(p)}" style="width:100%;height:100%;object-fit:cover"><b style="position:absolute;left:6px;top:4px;color:#ff0;font:bold 28px sans-serif;text-shadow:0 0 4px #000">${i + 1}</b></div>`).join('')}</body>`;
  size = { width: cols * (w + 4), height: Math.ceil(imgs.length / cols) * (h + 4) };
  args[1] = out;
} else {
  const [out, mine, ref, key = path.basename(out)] = args;
  const mineLeft = Math.random() < 0.5;
  const [a, b] = mineLeft ? [mine, ref] : [ref, mine];
  const w = 960, h = 540;
  html = `<body style="margin:0;background:#000;display:flex;gap:8px">${[a, b].map((p, i) => `<div style="position:relative;width:${w}px;height:${h}px"><img src="${b64(p)}" style="width:100%;height:100%;object-fit:cover"><b style="position:absolute;left:10px;top:6px;color:#fff;background:#000a;padding:2px 10px;font:bold 26px sans-serif">${'AB'[i]}</b></div>`).join('')}</body>`;
  size = { width: 2 * w + 8, height: h };
  const kp = path.join('shots', 'blind', '_clave.json');
  fs.mkdirSync(path.dirname(kp), { recursive: true });
  const k = fs.existsSync(kp) ? JSON.parse(fs.readFileSync(kp, 'utf8')) : {};
  k[key] = { propio: mineLeft ? 'A' : 'B', mine, ref };
  fs.writeFileSync(kp, JSON.stringify(k, null, 2));
}
const page = await browser.newPage({ viewport: size });
await page.setContent(html, { waitUntil: 'load' });
await page.screenshot({ path: args[1] === undefined ? args[0] : (args[0] === '--sheet' ? args[1] : args[0]) });
await browser.close();
console.log('ok');
