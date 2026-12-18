// Réglage du son de l'app : coupé ou non, et volume. Choix mémorisé, valable pour les vidéos et vocaux des parties.
// Le lecteur d'Instagram n'en dépend pas : une page ne peut pas régler le son d'un autre site.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useT } from './i18n.js';

const SOUND_KEY = 'guesswho_sound';
const DEFAULT_SOUND = { volume: 0.8, muted: false };

export const SoundContext = createContext(DEFAULT_SOUND);

function readSound() {
  try {
    const { volume, muted } = JSON.parse(localStorage.getItem(SOUND_KEY));
    if (volume >= 0 && volume <= 1) return { volume, muted: muted === true };
  } catch {
    // rien de mémorisé, ou illisible
  }
  return DEFAULT_SOUND;
}

export function useSoundSetting() {
  const [sound, setSound] = useState(readSound);
  const change = (value) => {
    setSound(value);
    localStorage.setItem(SOUND_KEY, JSON.stringify(value));
  };
  return [sound, change];
}

export function SoundControl({ sound, onChange }) {
  const t = useT();
  const silent = sound.muted || sound.volume === 0;
  const label = t(silent ? 'game.soundOn' : 'game.soundOff');
  // Remettre le son alors que la barre est à zéro : on revient au volume de départ, sinon rien ne s'entendrait.
  const toggle = () => onChange(silent ? { volume: sound.volume || DEFAULT_SOUND.volume, muted: false } : { ...sound, muted: true });
  return (
    <div className="sound-control">
      <button type="button" onClick={toggle} aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6.5 9H3v6h3.5l4.5 4z" fill="currentColor" />
          {silent ? <path d="m15.5 9.5 5 5m0-5-5 5" /> : <path d={sound.volume < 0.5 ? 'M15 9.2a4 4 0 0 1 0 5.6' : 'M15 9.2a4 4 0 0 1 0 5.6M17.8 6.4a8 8 0 0 1 0 11.2'} />}
        </svg>
      </button>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={silent ? 0 : sound.volume}
        aria-label={t('sound.volume')}
        onChange={(e) => onChange({ volume: Number(e.target.value), muted: false })}
      />
    </div>
  );
}

/**
 * Vidéo ou vocal au volume choisi. `auto` : lu d'office, avec le son.
 * Si le navigateur refuse le son (aucun clic depuis l'ouverture de la page), la vidéo part en muet
 * et le son (ou le vocal) arrive au premier clic n'importe où.
 */
export function Sounded({ as: Tag, auto = false, ...props }) {
  const ref = useRef(null);
  const { volume, muted } = useContext(SoundContext);
  const wanted = useRef(null);
  const blocked = useRef(false);
  wanted.current = { volume, muted };

  useEffect(() => {
    ref.current.volume = volume;
    if (!blocked.current) ref.current.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const el = ref.current;
    if (!auto) return;
    let gone = false;
    const retry = () => {
      blocked.current = false;
      el.muted = wanted.current.muted;
      el.play().catch(() => {});
    };
    el.play().catch((e) => {
      if (gone || e.name !== 'NotAllowedError') return;
      document.addEventListener('click', retry, { once: true });
      if (Tag !== 'video') return;
      blocked.current = true;
      el.muted = true;
      el.play().catch(() => {});
    });
    return () => {
      gone = true;
      document.removeEventListener('click', retry);
      el.pause();
    };
  }, [auto, props.src, Tag]);

  return <Tag ref={ref} {...props} />;
}
