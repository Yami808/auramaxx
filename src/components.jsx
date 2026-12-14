import { Fragment, useEffect, useRef, useState } from 'react';
import { LANGS, formatCount, useT } from './i18n.js';

// Thèmes proposés : couleurs de fond et d'accent (pastilles du menu). Les variables CSS sont dans styles.css.
export const THEMES = [
  { id: 'aura', bg: '#121212', color: '#ffd23f' },
  { id: 'neon', bg: '#110c1d', color: '#ff4fd8' },
  { id: 'ocean', bg: '#0b1622', color: '#3dd6f5' },
  { id: 'ember', bg: '#1a100c', color: '#ff7a3d' },
  { id: 'cream', bg: '#f6f2ea', color: '#e8590c', light: true },
  { id: 'candy', bg: '#fff0f5', color: '#d6336c', light: true },
];
export const DEFAULT_THEME = 'aura';

// Bouton + menu, partagé par le choix du thème et de la langue dans le pied de page.
function Picker({ side, label, icon, options, renderIcon, value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className={`picker picker-${side}${open ? ' open' : ''}`} ref={ref}>
      {open && (
        <ul className="picker-menu" role="listbox" aria-label={label}>
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                role="option"
                aria-selected={o.id === value}
                className={o.id === value ? 'active' : ''}
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
              >
                {renderIcon(o)}
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="picker-toggle" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        {icon}
        {label}
      </button>
    </div>
  );
}

export function ThemePicker({ value, onChange }) {
  const t = useT();
  const current = THEMES.find((o) => o.id === value) ?? THEMES[0];
  return (
    <Picker
      side="left"
      label={t('picker.theme')}
      icon={
        <span className="theme-dots" aria-hidden>
          {[current, ...THEMES.filter((o) => o !== current)].slice(0, 4).map((o) => (
            <span key={o.id} style={{ background: o.color }} />
          ))}
        </span>
      }
      options={THEMES.map((o) => ({ ...o, label: t(`theme.${o.id}`) }))}
      renderIcon={(o) => <span className="theme-dot" style={{ '--dot-bg': o.bg, '--dot-accent': o.color }} />}
      value={current.id}
      onChange={onChange}
    />
  );
}

export function LangPicker({ value, onChange }) {
  const t = useT();
  return (
    <Picker
      side="right"
      label={t('picker.lang')}
      icon={
        <span className="lang-code" aria-hidden>
          {value}
        </span>
      }
      options={LANGS}
      renderIcon={(o) => <span className="lang-code">{o.id}</span>}
      value={value}
      onChange={onChange}
    />
  );
}

// Contenu d'une conversation sur une ligne : « 5 participants, 120 messages, 14 photos ». Les médias absents sont omis.
export function Stats({ counts }) {
  const t = useT();
  const parts = Object.entries(counts)
    .filter(([key, n]) => n > 0 || key === 'participants' || key === 'messages')
    .map(([key, n]) => formatCount(t, `stats.${key}`, n));
  return (
    <p className="stats">
      {parts.map((part, i) => (
        <Fragment key={part}>
          <span>{part + (i < parts.length - 1 ? ',' : '')}</span>{' '}
        </Fragment>
      ))}
    </p>
  );
}
