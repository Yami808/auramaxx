import { useState } from 'react';
import { useT } from '../i18n.js';
import { SEO } from '../seo.js';
import ExportGuide, { APPS, AppGlyph } from './ExportGuide.jsx';
import Import from './Import.jsx';

const PLATFORM = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

export function ConvSummary({ conv, analysis }) {
  const t = useT();
  return (
    <div className="card stack">
      <div className="row">
        <h2 className="grow">{conv.title ?? PLATFORM[conv.platform]}</h2>
        {conv.title && <span className="tag">{PLATFORM[conv.platform]}</span>}
      </div>
      <div className={`stats stats-${2 + [analysis.photos, analysis.videos, analysis.audios].filter((n) => n > 0).length}`}>
        <div>
          <b>{conv.participants.length}</b>
          <span>{t('stats.participants')}</span>
        </div>
        <div>
          <b>{analysis.texts}</b>
          <span>{t('stats.messages')}</span>
        </div>
        {analysis.photos > 0 && (
          <div>
            <b>{analysis.photos}</b>
            <span>{t('stats.photos')}</span>
          </div>
        )}
        {analysis.videos > 0 && (
          <div>
            <b>{analysis.videos}</b>
            <span>{t('stats.videos')}</span>
          </div>
        )}
        {analysis.audios > 0 && (
          <div>
            <b>{analysis.audios}</b>
            <span>{t('stats.audios')}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function NameForm({ name, label, onSubmit }) {
  const t = useT();
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const clean = value.trim();
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!clean || busy) return;
        setBusy(true);
        await onSubmit(clean);
        setBusy(false);
      }}
    >
      <input
        className="input"
        placeholder={t('home.name')}
        maxLength={20}
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn" disabled={!clean || busy}>
        {label}
      </button>
    </form>
  );
}

export default function Home({ lang, conv, analysis, onImport, joinCode, setJoinCode, name, error, clearError, actions }) {
  const t = useT();
  const [code, setCode] = useState('');
  const [guide, setGuide] = useState(null); // appli dont on affiche le tutoriel d'export

  if (conv) {
    return (
      <div className="stack">
        <ConvSummary conv={conv} analysis={analysis} />
        {error && <div className="error">{error}</div>}
        <NameForm name={name} label={t('home.create')} onSubmit={actions.create} />
        <button type="button" className="btn btn-ghost" onClick={() => onImport(null)}>
          {t('home.changeFile')}
        </button>
      </div>
    );
  }

  if (joinCode) {
    return (
      <div className="stack">
        <div className="room-code center">{joinCode}</div>
        {error && <div className="error">{error}</div>}
        <NameForm name={name} label={t('home.join')} onSubmit={(n) => actions.join(joinCode, n)} />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            clearError();
            setJoinCode(null);
            history.replaceState(null, '', '/');
          }}
        >
          {t('back')}
        </button>
      </div>
    );
  }

  if (guide) {
    return (
      <div className="stack">
        {error && <div className="error">{error}</div>}
        <ExportGuide app={guide} onBack={() => setGuide(null)} onLoaded={onImport} />
      </div>
    );
  }

  const valid = /^[A-Za-z0-9]{5}$/.test(code);
  return (
    <div className="stack">
      {error && <div className="error">{error}</div>}
      <div className="intro">
        <h1>{SEO[lang].heading}</h1>
        <p>{SEO[lang].intro}</p>
      </div>
      <div className="apps">
        {Object.keys(APPS).map((id) => (
          <button key={id} type="button" className="app-tile" onClick={() => setGuide(id)}>
            <AppGlyph id={id} />
            <span>{APPS[id].name}</span>
          </button>
        ))}
      </div>
      <Import onLoaded={onImport} compact />
      <form
        className="join"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          clearError();
          setJoinCode(code.toUpperCase());
        }}
      >
        <input
          className="input code-input"
          placeholder="CODE"
          maxLength={5}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        <button type="submit" className="btn btn-secondary" disabled={!valid}>
          {t('home.join')}
        </button>
      </form>
      <p className="muted small center">{SEO[lang].privacy}</p>
    </div>
  );
}
