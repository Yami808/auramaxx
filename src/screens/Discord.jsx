import { useContext, useEffect, useRef, useState } from 'react';
import { useT } from '../i18n.js';
import { discordSettings, listChannels, loadChannel, login, loginUrl } from '../lib/discord.js';
import { analyze, playable } from '../lib/rounds.js';
import { searchConversations } from '../lib/search.js';
import { ImportedContext } from './Import.jsx';

// Session Discord de l'onglet : évite de se reconnecter pour changer de salon. Jamais écrite dans le navigateur.
let session = null;
// Le code de retour ne sert qu'une fois : une seule connexion, même si l'écran est monté deux fois.
let pending = null;
const loginOnce = (code) => (pending ??= login(code).then((s) => (session = s)));
// Serveur choisi et ses salons : on y revient après une partie, pour changer de salon sans tout refaire.
let picked = null; // { guild, channels, blocked }

const errorKey = (e) => (e?.code === 'empty' ? 'import.empty' : `dc.err.${['login', 'access', 'busy'].includes(e?.code) ? e.code : 'failed'}`);

function Picker({ title, empty, items, onPick, onBack, children }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const found = searchConversations(items, query);
  return (
    <>
      <p className="one-conv">{items.length ? title : empty}</p>
      {items.length > 8 && (
        <input type="search" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('dc.search')} aria-label={t('dc.search')} autoComplete="off" />
      )}
      {items.length > 0 && !found.length && (
        <p className="muted small center" role="status">
          {t('import.noMatch')}
        </p>
      )}
      <ul className="list">
        {found.map((item) => (
          <li key={item.key}>
            <button type="button" className="choice" onClick={() => onPick(item)}>
              <span className="grow">{item.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {children}
      <button type="button" className="btn btn-ghost" onClick={onBack}>
        {t('back')}
      </button>
    </>
  );
}

// Choix du serveur Discord, du salon, puis lecture des messages. `back` : retour de la page d'autorisation de Discord (readReturn).
export default function Discord({ settings, back, onLoaded }) {
  const t = useT();
  const [guilds, setGuilds] = useState(() => session?.guilds ?? null);
  const imported = useContext(ImportedContext);
  const resume = session && picked;
  const [guild, setGuild] = useState(() => (resume ? picked.guild : null));
  const [channels, setChannels] = useState(() => (resume ? picked.channels : null));
  const [blocked, setBlocked] = useState(() => (resume ? picked.blocked : [])); // salons que l'hôte lit, mais pas le bot
  const [busy, setBusy] = useState(() => Boolean(back?.code && !session));
  const [count, setCount] = useState(null); // messages lus, pendant le chargement
  const [error, setError] = useState(() => (back?.error ? errorKey({ code: back.error }) : null));
  const reading = useRef(null);

  const fail = (e) => {
    if (e.name === 'AbortError') return;
    setError(errorKey(e));
    if (e.code !== 'login') return;
    session = null;
    picked = null;
    setGuilds(null);
    setGuild(null);
    setChannels(null);
  };

  const openGuild = async (chosen) => {
    setError(null);
    setBusy(true);
    try {
      const found = await listChannels(session.token, chosen);
      picked = { guild: chosen, channels: found.channels, blocked: found.blocked };
      setGuild(chosen);
      setBlocked(found.blocked);
      setChannels(found.channels);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!back?.code || session) return undefined;
    let alive = true;
    loginOnce(back.code)
      .then(async (s) => {
        if (!alive) return;
        setGuilds(s.guilds);
        if (s.guilds.length === 1) await openGuild(s.guilds[0]);
      })
      .catch((e) => alive && fail(e))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => () => reading.current?.abort(), []);

  const openChannel = async (channel) => {
    setError(null);
    setCount(0);
    reading.current = new AbortController();
    try {
      const conv = await loadChannel(session.token, guild, { id: channel.key, name: channel.name }, { onProgress: setCount, signal: reading.current.signal });
      if (!playable(analyze(conv))) return setError('import.dull');
      imported?.set('discord');
      onLoaded(conv);
    } catch (e) {
      fail(e);
    } finally {
      setCount(null);
    }
  };

  const connect = (addBot) => location.assign(loginUrl(settings, { addBot }));
  const message = error && <div className="error">{t(error)}</div>;

  if (count !== null)
    return (
      <div className="stack center">
        <p role="status">{t('dc.loading', { n: count })}</p>
        <button type="button" className="btn btn-ghost" onClick={() => reading.current.abort()}>
          {t('dc.cancel')}
        </button>
      </div>
    );
  if (busy) return <p className="center" role="status">…</p>;
  if (channels)
    return (
      <div className="stack">
        {message}
        <Picker
          key="channels"
          title={t('dc.pickChannel')}
          empty={t('dc.noChannel')}
          items={channels.map((c) => ({ key: c.id, name: c.name, title: `#${c.name}` }))}
          onPick={openChannel}
          onBack={() => {
            setError(null);
            picked = null;
            setChannels(null);
          }}
        >
          {(blocked.length > 0 || !channels.length) && (
            <div className="guide-warn stack">
              {blocked.length > 0 && <p>{t('dc.blocked', { list: blocked.map((n) => `#${n}`).join(', ') })}</p>}
              <p>{t('dc.unlock')}</p>
            </div>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => openGuild(guild)}>
            {t('dc.refresh')}
          </button>
        </Picker>
      </div>
    );
  if (guilds)
    return (
      <div className="stack">
        {message}
        <Picker
          key="guilds"
          title={t('dc.pickGuild')}
          empty={t('dc.noGuild')}
          items={guilds.map((g) => ({ key: g.id, id: g.id, name: g.name, title: g.name }))}
          onPick={openGuild}
          onBack={() => {
            setError(null);
            setGuilds(null);
          }}
        />
      </div>
    );

  return (
    <div className="stack">
      {message}
      <ol className="guide">
        <li>{t('dc.step1', { add: t('dc.add') })}</li>
        <li>{t('dc.step2')}</li>
        <li>{t('dc.step3')}</li>
      </ol>
      <p className="guide-warn">{t('dc.rights', { already: t('dc.already') })}</p>
      <p className="muted small">{t('dc.private')}</p>
      <p className="muted small">{t('dc.privacy')}</p>
      <button type="button" className="btn" onClick={() => connect(true)}>
        {t('dc.add')}
      </button>
      <button type="button" className="btn btn-secondary" onClick={() => connect(false)}>
        {t('dc.already')}
      </button>
    </div>
  );
}

// null tant que la réponse n'est pas arrivée, ou si l'import Discord n'est pas activé : la tuile reste alors cachée.
export function useDiscordSettings() {
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    let alive = true;
    discordSettings().then((s) => alive && setSettings(s));
    return () => {
      alive = false;
    };
  }, []);
  return settings;
}
