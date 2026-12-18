// Lecture d'un .zip par morceaux (File ou Blob) : la liste des fichiers, placée à la fin de l'archive, puis chaque fichier
// au besoin. Un navigateur refuse de charger d'un coup un fichier de 2 Gio ou plus, taille courante d'un export Instagram.
import { inflateSync, strFromU8 } from 'fflate';

const END = 0x06054b50;
const END64 = 0x06064b50;
const LOCATOR64 = 0x07064b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX32 = 0xffffffff;
const END_SIZE = 22;
const LOCATOR_SIZE = 20;
const MAX_COMMENT = 65535;
const MAX_RATIO = 1032; // taux de compression maximal de deflate : au-delà, la taille annoncée est fausse

const viewOf = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const big = (view, o) => Number(view.getBigUint64(o, true));

async function bytesAt(blob, start, end) {
  if (start < 0 || end > blob.size || start > end) throw new Error('zip incomplet');
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

// Position, taille et nombre d'entrées de la liste des fichiers.
async function findDirectory(blob) {
  const from = Math.max(0, blob.size - END_SIZE - MAX_COMMENT - LOCATOR_SIZE);
  const tail = viewOf(await bytesAt(blob, from, blob.size));
  let o = tail.byteLength - END_SIZE;
  while (o >= 0 && tail.getUint32(o, true) !== END) o--;
  if (o < 0) throw new Error('zip incomplet');
  const dir = { count: tail.getUint16(o + 10, true), size: tail.getUint32(o + 12, true), offset: tail.getUint32(o + 16, true) };
  // Zip64 : archive de plus de 4 Gio ou de plus de 65 535 fichiers.
  const l = o - LOCATOR_SIZE;
  if (l < 0 || tail.getUint32(l, true) !== LOCATOR64) return dir;
  const at = big(tail, l + 8);
  const end = viewOf(await bytesAt(blob, at, at + 56));
  if (end.getUint32(0, true) !== END64) throw new Error('zip abîmé');
  return { count: big(end, 32), size: big(end, 40), offset: big(end, 48) };
}

// Les valeurs qui ne tiennent pas sur 32 bits sont dans le champ supplémentaire n° 1, dans cet ordre.
function readZip64(view, start, end, entry) {
  for (let o = start; o + 4 <= end; o += 4 + view.getUint16(o + 2, true)) {
    if (view.getUint16(o, true) !== 1) continue;
    let at = o + 4;
    for (const key of ['size', 'packed', 'offset']) {
      if (entry[key] !== MAX32) continue;
      entry[key] = big(view, at);
      at += 8;
    }
    return;
  }
}

/**
 * @param {Blob} blob
 * @returns {Promise<{ names: string[], read: (name: string) => Promise<Uint8Array|null> }>} `names` : sans les dossiers
 */
export async function openZip(blob) {
  const dir = await findDirectory(blob);
  const bytes = await bytesAt(blob, dir.offset, dir.offset + dir.size);
  const view = viewOf(bytes);
  const entries = new Map();
  for (let i = 0, o = 0; i < dir.count; i++) {
    if (view.getUint32(o, true) !== ENTRY) throw new Error('zip abîmé');
    const nameEnd = o + 46 + view.getUint16(o + 28, true);
    const extraEnd = nameEnd + view.getUint16(o + 30, true);
    const utf8 = view.getUint16(o + 8, true) & 0x800;
    const name = strFromU8(bytes.subarray(o + 46, nameEnd), !utf8);
    const entry = {
      method: view.getUint16(o + 10, true),
      packed: view.getUint32(o + 20, true),
      size: view.getUint32(o + 24, true),
      offset: view.getUint32(o + 42, true),
    };
    readZip64(view, nameEnd, extraEnd, entry);
    if (!name.endsWith('/') && !entries.has(name)) entries.set(name, entry);
    o = extraEnd + view.getUint16(o + 32, true);
  }

  const read = async (name) => {
    const e = entries.get(name);
    if (!e) return null;
    const local = viewOf(await bytesAt(blob, e.offset, e.offset + 30));
    if (local.getUint32(0, true) !== LOCAL) throw new Error('zip abîmé');
    const start = e.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    const data = await bytesAt(blob, start, start + e.packed);
    if (e.method === 0) return data;
    if (e.method !== 8 || e.size > e.packed * MAX_RATIO) throw new Error('zip non pris en charge');
    return inflateSync(data, { out: new Uint8Array(e.size) });
  };
  return { names: [...entries.keys()], read };
}
