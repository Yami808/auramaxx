import { useState } from 'react';
import { useT } from '../i18n.js';
import { openExportFromFiles } from '../lib/importer.js';
import { searchConversations } from '../lib/search.js';

// Codes d'erreur de l'import (traduits par les clés « import.* »).
const ERRORS = ['html', 'empty', 'unknown'];
const errorKey = (e) => `import.${ERRORS.includes(e?.code) ? e.code : 'unknown'}`;

export default function Import({ onLoaded, label, compact = false }) {
  const t = useT();
  const [error, setError] = useState(null); // clé de traduction
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState(null);
  const [query, setQuery] = useState('');
  const [drag, setDrag] = useState(false);

  const load = (entry) => {
    try {
      onLoaded(entry.load());
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const open = async (files) => {
    if (!files?.length) return;
    setError(null);
    setChoices(null);
    setQuery('');
    setBusy(true);
    try {
      const list = await openExportFromFiles(files);
      if (list.length === 1) load(list[0]);
      else setChoices(list.sort((a, b) => (b.size ?? 0) - (a.size ?? 0)));
    } catch (e) {
      console.error(e);
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  if (choices) {
    const found = searchConversations(choices, query);
    return (
      <div className="stack">
        <div className="one-conv">
          <span>1</span> {t('import.pickOne')}
        </div>
        <input
          type="search"
          className="input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('import.search')}
          aria-label={t('import.search')}
          autoComplete="off"
        />
        {!found.length && <p className="muted small" role="status">{t('import.noMatch')}</p>}
        <ul className="list">
          {found.map((c) => (
            <li key={c.key}>
              <button type="button" className="choice" onClick={() => load(c)}>
                <span className="grow">{c.title ?? c.key}</span>
                <span className="muted small">{c.size}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-ghost" onClick={() => setChoices(null)}>
          {t('back')}
        </button>
      </div>
    );
  }

  return (
    <div className="stack">
      {error && <div className="error">{t(error)}</div>}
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
          {busy ? '…' : (label ?? t('import.label'))}
          {!busy && <small>.zip · .txt · .json</small>}
        </span>
      </label>
    </div>
  );
}
