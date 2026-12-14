import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { debateSigns, findDebates } from '../src/lib/debates.js';
import { openExport } from '../src/lib/importer.js';

const T = Date.UTC(2026, 0, 1, 20, 0);
const conv = (lines) => ({ messages: lines.map(([author, sec, text]) => ({ author, timestamp: T + sec * 1000, text, reactions: [] })) });

const EGO = [
  ['Ana', 0, 'on refait un fifa samedi ?'],
  ['Max', 10, 'ouais comme ça je t’éclate encore'],
  ['Tom', 20, 'mdr t’as gagné une fois'],
  ['Max', 28, 'une fois ?? n’importe quoi, je suis meilleur que toi depuis toujours'],
  ['Tom', 36, 'jamais de la vie frère'],
  ['Max', 45, '1v1 quand tu veux'],
  ['Tom', 52, 'T’ES NUL ARRÊTE DE PARLER'],
  ['Ana', 60, 'oh calmez vous 🍿'],
  ['Max', 66, 'on parie combien'],
];
const DINNER = [
  ['Max', 0, 'on mange où ce soir ?'],
  ['Tom', 8, 'italien ?'],
  ['Max', 15, 'ok pour moi'],
  ['Tom', 22, '20h devant le resto'],
  ['Max', 30, 'parfait je réserve'],
  ['Tom', 38, 'top merci'],
  ['Max', 45, 'à toute'],
];

describe('signes de désaccord', () => {
  it('reconnaît désaccord, ego et tension, sans tenir compte des accents ni des lettres étirées', () => {
    expect(debateSigns('N’importe quoiiii').signs).toContain('desaccord');
    expect(debateSigns('je suis meilleur que toi').signs).toContain('ego');
    expect(debateSigns('vas-y laisse tomber, tu me saoules').signs).toContain('tension');
    expect(debateSigns('😡').signs).toEqual(['emoji']);
  });
  it('ignore les messages calmes, les rires en majuscules et les mots qui contiennent une insulte', () => {
    for (const t of ['on mange où ce soir ?', 'MDRRRR PTDR', 'content de te voir', 'la connexion marche', '', undefined, 'https://x.fr/ta-gueule']) {
      expect(debateSigns(t).strength, String(t)).toBe(0);
    }
  });
});

describe('débats', () => {
  it('trouve une guerre d’ego entre deux personnes, même si un autre s’en mêle', () => {
    const [d, ...rest] = findDebates(conv(EGO));
    expect(rest).toEqual([]);
    expect([...d.people].sort()).toEqual(['Max', 'Tom']);
    expect(d.level).toBe('sure');
    expect(d.spectators).toBe(1);
    expect(EGO[d.key][2]).toBe('T’ES NUL ARRÊTE DE PARLER'); // criée et pleine d'ego
  });
  it('trouve aussi une mésentente sans insulte, en moins net', () => {
    const found = findDebates(conv([
      ['Ana', 0, 'c’est toi qui devais prendre le pain'],
      ['Tom', 40, 'j’ai jamais dit ça'],
      ['Ana', 70, 'relis le groupe'],
      ['Tom', 100, 'bref comme tu veux'],
      ['Ana', 120, 'ok.'],
    ]));
    expect(found).toHaveLength(1);
    expect(found[0].level).not.toBe('sure');
  });
  it('un échange rapide mais calme n’est pas un débat', () => {
    expect(findDebates(conv(DINNER))).toEqual([]);
  });
  it('les mêmes phrases étalées sur des heures ne sont pas un débat', () => {
    expect(findDebates(conv(EGO.map(([a, s, t]) => [a, s * 100, t])))).toEqual([]);
  });
  it('sépare deux débats éloignés et ignore une conversation vide', () => {
    expect(findDebates(conv([...EGO, ...EGO.map(([a, s, t]) => [a, s + 7200, t])]))).toHaveLength(2);
    expect(findDebates(conv([]))).toEqual([]);
  });
  it('reste rapide sur une grosse conversation', () => {
    const big = [];
    for (let k = 0; k < 8000; k++) for (const [a, s, t] of k % 10 ? DINNER : EGO) big.push([a, k * 600 + s, t]);
    const start = Date.now();
    expect(findDebates(conv(big))).toHaveLength(800);
    expect(Date.now() - start).toBeLessThan(5000);
  });
  it('tourne sur les exports d’exemple', () => {
    const load = (name) => openExport([{ name, data: new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url))) }])[0].load();
    for (const f of ['whatsapp-android-fr.txt', 'whatsapp-ios-en.txt', 'instagram-export.zip']) expect(Array.isArray(findDebates(load(f)))).toBe(true);
  });
});
