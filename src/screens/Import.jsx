import { createContext, useContext, useState } from 'react';
import { useT } from '../i18n.js';
import { droppedFiles, openExportFromFiles } from '../lib/importer.js';
import { analyze, playable } from '../lib/rounds.js';
import { searchConversations } from '../lib/search.js';

// Codes d'erreur de l'import (traduits par les clés « import.* »).
const ERRORS = ['html', 'empty', 'media', 'dull', 'unreadable', 'unknown'];
const errorKey = (e) => `import.${ERRORS.includes(e?.code) ? e.code : 'unknown'}`;

// Dernier import, gardé par App pour revenir au choix de la conversation après une partie :
// la liste des conversations d'un export, 'discord' (salons Discord), ou null.
export const ImportedContext = createContext(null);

export default function Import({ onLoaded, label, hint = '.zip · .txt · .json', folder = false, compact = false }) {
  const t = useT();
  const [error, setError] = useState(null); // clé de traduction
  const [busy, setBusy] = useState(false);
  const shared = useContext(ImportedContext);
  const [ownChoices, setOwnChoices] = useState(null);
  const choices = shared ? (Array.isArray(shared.value) ? shared.value : null) : ownChoices;
  const setChoices = shared ? shared.set : setOwnChoices;
  const [query, setQuery] = useState('');
  const [drag, setDrag] = useState(false);

  const load = (entry) => {
    setError(null);
    try {
      const conv = entry.load();
      if (!playable(analyze(conv))) return setError('import.dull');
      onLoaded(conv);
    } catch (e) {
      setError(errorKey(e));
    }
  };

  // `picked` : fichiers choisis, ou promesse des fichiers déposés (dossiers parcourus).
  const open = async (picked) => {
    setError(null);
    setChoices(null);
    setQuery('');
    setBusy(true);
    try {
      const files = await picked;
      if (!files?.length) return;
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
        <p className="one-conv">{t('import.pickOne')}</p>
        {error && <div className="error" role="alert">{t(error)}</div>}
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
          open(droppedFiles(e.dataTransfer));
        }}
      >
        <input
          type="file"
          multiple
          hidden
          {...(folder ? { webkitdirectory: '' } : { accept: '.zip,.txt,.json,.html' })}
          onChange={(e) => open(e.target.files)}
        />
        <span className="drop-label">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4m-4 4 4-4 4 4M4 20h16" />
          </svg>
          {busy ? '…' : (label ?? t('import.label'))}
          {!busy && hint && <small>{hint}</small>}
        </span>
      </label>
    </div>
  );
}
