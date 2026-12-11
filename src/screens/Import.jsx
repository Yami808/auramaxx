import { useState } from 'react';
import { openExportFromFiles } from '../lib/importer.js';

const ERRORS = {
  html: 'Export HTML détecté. Refais l’export en choisissant le format JSON.',
  empty: 'Aucun message dans cette conversation.',
  unknown: 'Format non reconnu.',
};

export default function Import({ onLoaded, label = 'Importer une conversation', compact = false }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState(null);
  const [drag, setDrag] = useState(false);

  const load = (entry) => {
    try {
      onLoaded(entry.load());
    } catch (e) {
      setError(ERRORS[e.code] ?? ERRORS.unknown);
    }
  };

  const open = async (files) => {
    if (!files?.length) return;
    setError(null);
    setChoices(null);
    setBusy(true);
    try {
      const list = await openExportFromFiles(files);
      if (list.length === 1) load(list[0]);
      else setChoices(list.sort((a, b) => (b.size ?? 0) - (a.size ?? 0)));
    } catch (e) {
      console.error(e);
      setError(ERRORS[e.code] ?? ERRORS.unknown);
    } finally {
      setBusy(false);
    }
  };

  if (choices) {
    return (
      <div className="stack">
        <div className="one-conv">
          <span>1</span> conversation à choisir
        </div>
        <ul className="list">
          {choices.map((c) => (
            <li key={c.key}>
              <button type="button" className="choice" onClick={() => load(c)}>
                <span className="grow">{c.title ?? c.key}</span>
                <span className="muted small">{c.size}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-ghost" onClick={() => setChoices(null)}>
          Retour
        </button>
      </div>
    );
  }

  return (
    <div className="stack">
      {error && <div className="error">{error}</div>}
      <label
        className={`dropzone${compact ? ' dropzone-compact' : ''}${drag ? ' over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          open(e.dataTransfer.files);
        }}
      >
        <input type="file" accept=".zip,.txt,.json,.html" multiple hidden onChange={(e) => open(e.target.files)} />
        <span className="drop-label">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4m-4 4 4-4 4 4M4 20h16" />
          </svg>
          {busy ? '…' : label}
          {!busy && <small>.zip · .txt · .json</small>}
        </span>
      </label>
    </div>
  );
}
