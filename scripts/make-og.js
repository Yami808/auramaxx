// Génère public/og/<langue>.png (1200 × 630), l'image des aperçus de lien, avec Chrome sans fenêtre.
// node scripts/make-og.js ; CHROME=… si Chrome n'est pas à l'endroit habituel.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEO } from '../src/seo.js';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public/og');
const logo = fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');

// Message et prénoms inventés.
const SCENES = {
  fr: ['j’ai attendu 20 min devant le mauvais restaurant', ['Léa', 'Hugo', 'Inès']],
  en: ['I waited 20 minutes outside the wrong restaurant', ['Emma', 'Jack', 'Olivia']],
  de: ['ich hab 20 Minuten vor dem falschen Restaurant gewartet', ['Lena', 'Jonas', 'Mia']],
  es: ['he esperado 20 minutos en el restaurante equivocado', ['Lucía', 'Pablo', 'Carla']],
  it: ['ho aspettato 20 minuti davanti al ristorante sbagliato', ['Giulia', 'Marco', 'Sara']],
  pt: ['esperei 20 minutos na frente do restaurante errado', ['Ana', 'Pedro', 'Júlia']],
  ru: ['я 20 минут ждал не у того ресторана', ['Аня', 'Миша', 'Лена']],
};

const page = (lang) => {
  const [message, names] = SCENES[lang];
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;padding:64px 72px;background:#121212;color:#fff;font-family:'Segoe UI',system-ui,sans-serif;
display:grid;grid-template-columns:470px 1fr;gap:64px;align-items:center;overflow:hidden}
.brand{display:flex;align-items:center;gap:18px;color:#ffd23f;font-size:44px;font-weight:900;letter-spacing:-1px;margin-bottom:40px}
.brand svg{width:76px;height:76px}
h1{font-size:60px;line-height:1.1;font-weight:800;letter-spacing:-1px}
.who{color:#a8a8a8;font-size:26px;font-weight:600;margin:0 0 8px 24px}
.bubble{background:#ffd23f;color:#121212;border-radius:32px;border-bottom-left-radius:8px;padding:26px 32px;font-size:36px;line-height:1.25;font-weight:600;margin-bottom:32px}
.choice{background:#1e1e1e;border:3px solid #2a2a2a;border-radius:20px;padding:16px 28px;font-size:30px;font-weight:600;margin-top:14px}
</style><div><div class="brand">${logo}guesswho</div><h1>${SEO[lang].heading}</h1></div>
<div><div class="who">???</div><div class="bubble">${message}</div>${names.map((n) => `<div class="choice">${n}</div>`).join('')}</div></html>`;
};

fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-'));
for (const lang of Object.keys(SEO)) {
  const file = path.join(tmp, `${lang}.html`);
  fs.writeFileSync(file, page(lang));
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630',
    `--user-data-dir=${path.join(tmp, 'profil')}`, `--screenshot=${path.join(out, `${lang}.png`)}`, pathToFileURL(file).href,
  ], { stdio: 'ignore' });
}
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
