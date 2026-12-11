// Envoi d'un fichier gardé en mémoire, avec prise en charge des requêtes Range
// (Safari refuse de lire une vidéo si le serveur ne sait pas en renvoyer un morceau).

/**
 * Interprète un en-tête « Range: bytes=… » (une seule plage).
 * @returns {{ start: number, end: number } | null | 'invalid'} null = pas de plage demandée, 'invalid' = plage hors du fichier
 */
export function parseRange(header, size) {
  if (typeof header !== 'string' || !header.trim()) return null;
  const m = header.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return m ? 'invalid' : null; // plages multiples ou unité inconnue : fichier entier
  let start;
  let end;
  if (!m[1]) {
    // « bytes=-500 » : les 500 derniers octets
    const suffix = Number(m[2]);
    if (!suffix) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  if (start >= size || start > end) return 'invalid';
  return { start, end };
}

/** Répond avec le tampon entier (200) ou le morceau demandé (206). Jamais mis en cache. */
export function sendBuffer(req, res, buf, type) {
  res.set({ 'Content-Type': type, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' });
  const range = parseRange(req.headers.range, buf.length);
  if (range === 'invalid') {
    res.set('Content-Range', `bytes */${buf.length}`);
    return res.status(416).end();
  }
  if (!range) {
    res.set('Content-Length', String(buf.length));
    return req.method === 'HEAD' ? res.end() : res.end(buf);
  }
  const { start, end } = range;
  res.status(206).set({ 'Content-Range': `bytes ${start}-${end}/${buf.length}`, 'Content-Length': String(end - start + 1) });
  return req.method === 'HEAD' ? res.end() : res.end(buf.subarray(start, end + 1));
}
