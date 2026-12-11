import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { analyze } from './lib/rounds.js';
import Game from './screens/Game.jsx';
import Home from './screens/Home.jsx';
import Lobby from './screens/Lobby.jsx';
import Preview from './screens/Preview.jsx';

const SEAT_KEY = 'qadc_seat'; // { code, token } pour retrouver sa place après un rechargement
const NAME_KEY = 'qadc_name';

const ERRORS = {
  noRoom: 'Salon introuvable.',
  full: 'Salon complet.',
  name: 'Choisis un prénom.',
  tooMany: 'Trop de tentatives, réessaie dans une minute.',
  invalid: 'Pas assez de messages pour lancer une partie.',
  busy: 'Serveur saturé, réessaie dans quelques minutes.',
  closed: 'Le salon a été fermé.',
};

const codeFromPath = () => location.pathname.match(/^\/r\/([A-Za-z0-9]{5})$/)?.[1]?.toUpperCase() ?? null;
const goTo = (path) => location.pathname !== path && history.replaceState(null, '', path);
const readSeat = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SEAT_KEY));
  } catch {
    return null;
  }
};

export default function App() {
  const [conv, setConv] = useState(null); // conversation importée (hôte uniquement, reste dans le navigateur)
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [joinCode, setJoinCode] = useState(codeFromPath);
  const socketRef = useRef(null);
  const analysis = useMemo(() => (conv ? analyze(conv) : null), [conv]);

  useEffect(() => {
    const socket = io();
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
      setError(ERRORS.closed);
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

  const emit = (event, payload = {}) =>
    new Promise((resolve) => socketRef.current?.emit(event, payload, (res) => resolve(res ?? {})));

  const seated = (res) => {
    if (res.error) return setError(ERRORS[res.error] ?? ERRORS.noRoom);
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
      setError(res.error ? (ERRORS[res.error] ?? ERRORS.invalid) : null);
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

  let screen;
  if (room && me) {
    screen =
      room.phase === 'lobby' ? (
        <Lobby room={room} me={me} conv={conv} analysis={analysis} onImport={setConv} actions={actions} error={error} />
      ) : (
        <Game room={room} me={me} conv={conv} analysis={analysis} onImport={setConv} actions={actions} error={error} />
      );
  } else if (preview && conv) {
    screen = <Preview conv={conv} onReset={() => setConv(null)} />;
  } else {
    screen = (
      <Home
        conv={conv}
        analysis={analysis}
        onImport={setConv}
        joinCode={joinCode}
        setJoinCode={setJoinCode}
        name={name}
        error={error}
        clearError={() => setError(null)}
        actions={actions}
      />
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <span className="logo">Auramaxx</span>
      </header>
      <main>{screen}</main>
    </div>
  );
}
