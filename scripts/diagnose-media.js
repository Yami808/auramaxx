// Diagnostic local : pourquoi les photos / vidéos d'un export n'apparaissent pas ?
// Usage : node scripts/diagnose-media.js <export.zip> [autre-partie.zip …]
// Rien n'est envoyé nulle part : le script lit les fichiers et affiche des comptes.
import fs from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { openExport } from '../src/lib/importer.js';
import { analyze } from '../src/lib/rounds.js';
import { extension } from '../src/lib/parsers/common.js';

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage : node scripts/diagnose-media.js <export.zip> [autre-partie.zip …]');
  process.exit(1);
}
const files = args.map((p) => ({ name: path.basename(p), data: new Uint8Array(fs.readFileSync(p)) }));

const tally = (list) => Object.entries(list.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);

// 1. Contenu brut des zips
for (const f of files) {
  console.log(`\n=== ${f.name} (${(f.data.length / 1024 / 1024).toFixed(1)} Mo)`);
  if (f.data[0] !== 0x50 || f.data[1] !== 0x4b) {
    console.log('  pas un zip');
    continue;
  }
  const names = [];
  unzipSync(f.data, { filter: (e) => (names.push(e.name), false) });
  const exts = tally(names.filter((n) => !n.endsWith('/')).map((n) => extension(n) || '(sans extension)'));
  console.log(`  ${names.length} entrées ; extensions : ${exts.map(([e, n]) => `${e}×${n}`).join(', ')}`);
  console.log('  exemples :', names.filter((n) => /\.(jpe?g|png|heic|webp|gif|mp4|mov|3gp)$/i.test(n)).slice(0, 5));
}

// 2. Ce que l'import en tire
const list = openExport(files);
console.log(`\n${list.length} conversation(s) trouvée(s)`);
for (const c of list) {
  const conv = c.load();
  const withAtt = conv.messages.filter((m) => m.attachment);
  console.log(`\n--- ${c.platform} · ${conv.title ?? c.key} · ${conv.messages.length} messages`);
  console.log('  pièces jointes par type :', tally(withAtt.map((m) => `${m.attachment.kind}${m.attachment.missing ? ' (absent)' : ''}`)));
  console.log('  photos reliées :', conv.messages.filter((m) => m.photo).length, '· vidéos reliées :', conv.messages.filter((m) => m.video).length);
  const missing = withAtt.filter((m) => m.attachment.missing && ['image', 'video', 'unknown'].includes(m.attachment.kind));
  if (missing.length) console.log('  exemples de médias non retrouvés :', missing.slice(0, 5).map((m) => m.attachment.name ?? '(omis dans l’export)'));
  const present = withAtt.filter((m) => !m.attachment.missing && !m.photo && !m.video && ['image', 'video'].includes(m.attachment.kind));
  if (present.length) console.log('  présents mais format non pris en charge :', tally(present.map((m) => extension(m.attachment.name ?? ''))));
  // Lignes qui citent un fichier média sans avoir été reconnues comme pièce jointe
  const unrecognized = conv.messages.filter((m) => !m.attachment && /\.(jpe?g|png|heic|webp|mp4|mov|3gp)\b/i.test(m.text));
  if (unrecognized.length) console.log('  textes citant un média non reconnu :', unrecognized.slice(0, 5).map((m) => JSON.stringify(m.text.slice(0, 120))));

  const a = analyze(conv);
  const count = (k) => a.scored.filter((s) => s.kind === k).length;
  console.log(`  manches possibles : ${count('photo')} photos, ${count('video')} vidéos ; ayant fait rire/réagir : ${a.photos} photos, ${a.videos} vidéos`);
}
