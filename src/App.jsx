import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { DEFAULT_THEME, LangPicker, THEMES, ThemePicker } from './components.jsx';
import { I18nContext, detectLang, makeT } from './i18n.js';
import { DISCORD_PATH, readReturn } from './lib/discord.js';
import { analyze } from './lib/rounds.js';
import { SoundContext, SoundControl, useSoundSetting } from './sound.jsx';
import { SEO, langFromPath } from './seo.js';
import Game from './screens/Game.jsx';
import Home from './screens/Home.jsx';
import { ImportedContext } from './screens/Import.jsx';
import Legal from './screens/Legal.jsx';
import Lobby from './screens/Lobby.jsx';
import Preview from './screens/Preview.jsx';

const SEAT_KEY = 'qadc_seat'; // { code, token } pour retrouver sa place après un rechargement
const NAME_KEY = 'qadc_name';
const THEME_KEY = 'guesswho_theme';
const LANG_KEY = 'guesswho_lang';

// Codes d'erreur renvoyés par le serveur (traduits par les clés « err.* »).
const ERRORS = ['noRoom', 'full', 'playing', 'name', 'tooMany', 'invalid', 'busy', 'closed', 'lost'];
const errorKey = (code, fallback) => `err.${ERRORS.includes(code) ? code : fallback}`;
const readTheme = () => {
  const stored = localStorage.getItem(THEME_KEY);
  return THEMES.some((o) => o.id === stored) ? stored : DEFAULT_THEME;
};

const LEGAL_PATH = '/legal';
const codeFromPath = () => location.pathname.match(/^\/r\/([A-Za-z0-9]{5})$/)?.[1]?.toUpperCase() ?? null;
const goTo = (path) => location.pathname !== path && history.replaceState(null, '', path);
// Retour de la page d'autorisation de Discord, lu une seule fois ; le code est aussitôt retiré de l'adresse.
const readDiscordReturn = () => {
  if (location.pathname !== DISCORD_PATH) return null;
  const back = readReturn(location.search);
  goTo('/');
  return back;
};
const firstDiscordReturn = readDiscordReturn();
const readSeat = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SEAT_KEY));
  } catch {
    return null;
  }
};

export default function App() {
  const [conv, setConv] = useState(null); // conversation importée (hôte uniquement, reste dans le navigateur)
  // Dernier import (liste des conversations d'un export, ou 'discord') : en quittant une partie, on revient au choix de la conversation.
  const [imported, setImported] = useState(null);
  const importedValue = useMemo(() => ({ value: imported, set: setImported }), [imported]);
  const changeFile = () => {
    setImported(null);
    setConv(null);
  };
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null); // clé de traduction
  const [theme, setTheme] = useState(readTheme);
  const [sound, setSound] = useSoundSetting();
  const [lang, setLang] = useState(() => langFromPath(location.pathname) ?? detectLang(localStorage.getItem(LANG_KEY)));
  const t = useMemo(() => makeT(lang), [lang]);
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [joinCode, setJoinCode] = useState(codeFromPath);
  const [legal, setLegal] = useState(() => location.pathname === LEGAL_PATH); // page confidentialité & mentions légales
  const [discordReturn, setDiscordReturn] = useState(firstDiscordReturn);
  const socketRef = useRef(null);
  const analysis = useMemo(() => (conv ? analyze(conv) : null), [conv]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.scheme = THEMES.find((o) => o.id === theme)?.light ? 'light' : 'dark';
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = SEO[lang].title;
  }, [lang]);

  const pickTheme = (value) => {
    setTheme(value);
    localStorage.setItem(THEME_KEY, value);
  };

  const pickLang = (value) => {
    setLang(value);
    localStorage.setItem(LANG_KEY, value);
    if (langFromPath(location.pathname)) goTo(`/${value}`);
  };

  useEffect(() => {
    // WebSocket d'abord : le seul transport sur Cloudflare. Le repli HTTP sert sur les réseaux qui bloquent les WebSockets.
    const socket = io({ transports: ['websocket', 'polling'], tryAllTransports: true });
    socketRef.current = socket;
    socket.on('room:state', (state) => {
      // Le chrono est recalculé ici pour ne pas dépendre de l'heure des appareils.
      const deadline = state.round ? Date.now() + state.round.timeLeftMs : null;
      const nextAt = state.reveal ? Date.now() + state.reveal.nextInMs : null;
      setRoom({ ...state, deadline, nextAt });
      goTo(`/r/${state.code}`);
    });
    socket.on('room:closed', () => {
      sessionStorage.removeItem(SEAT_KEY);
      setRoom(null);
      setMe(null);
      setJoinCode(null);
      setError('err.closed');
      goTo('/');
    });
    socket.on('connect', () => {
      const seat = readSeat();
      const code = codeFromPath();
      if (!seat || seat.code !== code) return;
      socket.emit('room:join', { code, token: seat.token }, (res) => {
        if (res?.error) {
          sessionStorage.removeItem(SEAT_KEY);
          setRoom(null);
          return;
        }
        setMe(res.playerId);
      });
    });
    return () => socket.disconnect();
  }, []);

  // Si la connexion tombe avant la réponse, celle-ci n'arrivera jamais : on rend la main au lieu d'attendre.
  const emit = (event, payload = {}) =>
    new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve({ error: 'lost' });
      const lost = () => resolve({ error: 'lost' });
      socket.once('disconnect', lost);
      socket.emit(event, payload, (res) => {
        socket.off('disconnect', lost);
        resolve(res ?? {});
      });
    });

  const seated = (res) => {
    if (res.error) return setError(errorKey(res.error, 'noRoom'));
    sessionStorage.setItem(SEAT_KEY, JSON.stringify({ code: res.code, token: res.token }));
    setMe(res.playerId);
    setError(null);
  };

  const rememberName = (n) => {
    setName(n);
    localStorage.setItem(NAME_KEY, n);
  };

  const actions = {
    create: async (n) => {
      rememberName(n);
      seated(await emit('room:create', { name: n }));
    },
    join: async (code, n) => {
      rememberName(n);
      seated(await emit('room:join', { code, name: n }));
    },
    start: async (game) => {
      // Les vidéos partent d'abord, une par une ; le lancement ne porte que leurs identifiants.
      // Une vidéo refusée (serveur saturé…) fait simplement perdre sa manche.
      const rounds = [];
      for (const round of game.rounds) {
        if (round.kind !== 'video') {
          rounds.push(round);
          continue;
        }
        const up = await emit('game:video', { data: round.video });
        if (up.ok) rounds.push({ ...round, video: up.id });
      }
      const res = await emit('game:start', { ...game, rounds });
      setError(res.error ? errorKey(res.error, 'invalid') : null);
    },
    vote: (choice) => socketRef.current?.emit('game:vote', { choice }),
    next: () => socketRef.current?.emit('game:next'),
    lobby: () => socketRef.current?.emit('game:lobby'),
    leave: async () => {
      await emit('room:leave');
      sessionStorage.removeItem(SEAT_KEY);
      setRoom(null);
      setMe(null);
      setJoinCode(null);
      setConv(null);
      goTo('/');
    },
  };

  // Aperçu solo (vérification du choix des messages) : /?apercu
  const preview = new URLSearchParams(location.search).has('apercu');

  const message = error && t(error);
  // Page confidentialité & mentions légales, hors salon : on revient à l'écran d'avant (adresse de salon comprise).
  const openLegal = () => {
    setLegal(true);
    window.scrollTo(0, 0);
  };
  const closeLegal = () => {
    setLegal(false);
    if (location.pathname === LEGAL_PATH) goTo('/');
  };

  let screen;
  if (legal && !(room && me)) {
    screen = <Legal lang={lang} onBack={closeLegal} />;
  } else if (room && me) {
    screen =
      room.phase === 'lobby' ? (
        <Lobby room={room} me={me} conv={conv} analysis={analysis} onImport={setConv} actions={actions} error={message} />
      ) : (
        <Game room={room} me={me} conv={conv} analysis={analysis} onImport={setConv} actions={actions} error={message} />
      );
  } else if (preview && conv) {
    screen = <Preview conv={conv} onReset={changeFile} />;
  } else {
    screen = (
      <Home
        lang={lang}
        conv={conv}
        analysis={analysis}
        onImport={setConv}
        onChangeFile={changeFile}
        joinCode={joinCode}
        setJoinCode={setJoinCode}
        name={name}
        error={message}
        clearError={() => setError(null)}
        actions={actions}
        discordReturn={discordReturn}
        clearDiscordReturn={() => setDiscordReturn(null)}
      />
    );
  }

  return (
    <I18nContext.Provider value={t}>
      <div className="app">
        <header className="topbar">
          <span className="logo">GuessWho</span>
          <SoundControl sound={sound} onChange={setSound} />
        </header>
        <main>
          <SoundContext.Provider value={sound}>
            <ImportedContext.Provider value={importedValue}>{screen}</ImportedContext.Provider>
          </SoundContext.Provider>
        </main>
        <footer className="footer">
          <div className="pickers">
            <ThemePicker value={theme} onChange={pickTheme} />
            <LangPicker value={lang} onChange={pickLang} />
          </div>
          {!(room && me) && !legal && (
            <button type="button" className="link" onClick={openLegal}>
              {t('legal.link')}
            </button>
          )}
        </footer>
      </div>
    </I18nContext.Provider>
  );
}
