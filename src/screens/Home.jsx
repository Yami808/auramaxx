import { useContext, useState } from 'react';
import { Stats } from '../components.jsx';
import { useT } from '../i18n.js';
import { SEO } from '../seo.js';
import { useDiscordSettings } from './Discord.jsx';
import ExportGuide, { APPS, AppGlyph } from './ExportGuide.jsx';
import Import, { ImportedContext } from './Import.jsx';

export function ConvSummary({ conv, analysis }) {
  return (
    <div className="card stack">
      <div className="row">
        <h2 className="grow">{conv.title ?? APPS[conv.platform].name}</h2>
        {conv.title && <span className="tag">{APPS[conv.platform].name}</span>}
      </div>
      <Stats
        counts={{
          participants: conv.participants.length,
          messages: analysis.texts,
          photos: analysis.photos,
          videos: analysis.videos,
          reels: analysis.reels,
          audios: analysis.audios,
        }}
      />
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

export default function Home({ lang, conv, analysis, onImport, onChangeFile, joinCode, setJoinCode, name, error, clearError, actions, discordReturn, clearDiscordReturn }) {
  const t = useT();
  const [code, setCode] = useState('');
  const shared = useContext(ImportedContext);
  const imported = shared?.value;
  // Retour d'une partie Discord : on rouvre directement le choix du salon.
  const [guide, setGuide] = useState(discordReturn || imported === 'discord' ? 'discord' : null); // appli dont on affiche le tutoriel d'export
  const discordSettings = useDiscordSettings();

  if (conv) {
    return (
      <div className="stack">
        <ConvSummary conv={conv} analysis={analysis} />
        {error && <div className="error">{error}</div>}
        <NameForm name={name} label={t('home.create')} onSubmit={actions.create} />
        {imported && (
          <button type="button" className="btn btn-secondary" onClick={() => onImport(null)}>
            {t('home.changeConv')}
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={onChangeFile}>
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
        <ExportGuide
          app={guide}
          onBack={() => {
            clearDiscordReturn();
            if (imported === 'discord') shared.set(null);
            setGuide(null);
          }}
          onLoaded={(loaded) => {
            clearDiscordReturn();
            onImport(loaded);
          }}
          discord={{ settings: discordSettings, back: discordReturn }}
        />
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
        {Object.keys(APPS).filter((id) => id !== 'discord' || discordSettings).map((id) => (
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
