import { useState } from 'react';
import { useT } from '../i18n.js';
import Import from './Import.jsx';

// Petites icônes en trait, couleur héritée (currentColor).
const ICONS = {
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  dots: (
    <>
      <circle cx="12" cy="5" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="12" cy="19" r="1.4" />
    </>
  ),
  share: <path d="M12 15V3m-4 4 4-4 4 4M5 11v9h14v-9" />,
  photo: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m3 17 5-5 4 4 3-3 6 6" />
    </>
  ),
  folder: <path d="M3 6h6l2 2h10v11H3z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
    </>
  ),
  export: <path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4" />,
  sliders: <path d="M4 7h10m4 0h2M4 17h4m4 0h8M16 5v4M10 15v4" />,
  bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zm4 4h4" />,
  upload: <path d="M12 16V4m-4 4 4-4 4 4M4 20h16" />,
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

// Glyphes simples pour les tuiles (pas de logos officiels).
export const APPS = {
  whatsapp: { name: 'WhatsApp', glyph: <path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18.4z" /> },
  instagram: {
    name: 'Instagram',
    glyph: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="5" />
        <circle cx="12" cy="12" r="3.6" />
        <circle cx="16.8" cy="7.2" r="0.6" fill="currentColor" />
      </>
    ),
  },
  messenger: { name: 'Messenger', glyph: <path d="M12 3.5c-4.9 0-8.5 3.4-8.5 7.8 0 2.4 1.1 4.5 2.9 5.9V21l3.1-1.7c.8.2 1.6.3 2.5.3 4.9 0 8.5-3.4 8.5-7.8S16.9 3.5 12 3.5zM7 14l3.5-3.6 2 2L16.5 9 13 12.7l-2-2z" /> },
};

export function AppGlyph({ id }) {
  return (
    <span className={`app-glyph app-${id}`}>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        {APPS[id].glyph}
      </svg>
    </span>
  );
}

// Étape : icône + chemin de menus (puces) et/ou choix à faire (bon / mauvais), dans la langue choisie.
// `profile` : le compte à choisir dans l'export (Facebook et Instagram y sont souvent réunis).
const meta = (t, entry, profile) => [
  { icon: 'user', path: [...entry, t('meta.accounts')] },
  { icon: 'export', path: [t('meta.yourInfo'), t('meta.exportInfo'), t('meta.createExport'), profile, t('meta.toDevice')] },
  {
    icon: 'sliders',
    picks: [
      { on: t('meta.messages'), off: t('meta.all') },
      { on: 'JSON', off: 'HTML' },
      { on: t('meta.allTime') },
      { on: t('meta.mediaQuality'), note: t('meta.yourChoice') },
    ],
  },
  { icon: 'bell', path: [t('meta.start'), t('meta.notification'), t('meta.download')] },
];

// Chemins de menus vérifiés dans les pages d'aide de WhatsApp, Instagram, Facebook et Messenger (décembre 2026).
// Variantes par appareil : `on` dit si c'est celui du visiteur, `notes` s'affiche sous les étapes (`warn` : mise en garde).
const isAndroid = () => /android/i.test(navigator.userAgent);
const isApple = () => /iphone|ipad|macintosh/i.test(navigator.userAgent);
const isPhone = () => /android|iphone|ipad/i.test(navigator.userAgent);

const GUIDES = {
  whatsapp: (t) => [
    {
      id: 'apple',
      label: 'iPhone / Mac',
      on: isApple,
      steps: [
        { icon: 'chat', path: [t('wa.chats'), t('wa.group')] },
        { icon: 'share', path: [t('wa.export')] },
        { icon: 'photo', picks: [{ on: t('wa.attach'), off: t('wa.noMedia') }] },
        { icon: 'folder', path: [t('wa.saveFiles'), t('wa.thenHere')] },
      ],
    },
    {
      id: 'android',
      label: 'Android',
      on: isAndroid,
      steps: [
        { icon: 'chat', path: [t('wa.chats')] },
        { icon: 'dots', path: ['⋮', t('wa.more'), t('wa.export')] },
        { icon: 'photo', picks: [{ on: t('wa.include'), off: t('wa.noMedia') }] },
        { icon: 'folder', path: [t('wa.saveZip'), t('wa.where')] },
      ],
    },
    {
      id: 'pc',
      label: 'PC',
      on: () => true,
      // WhatsApp pour Windows et WhatsApp Web : l'export existe, mais toujours sans les médias.
      steps: [
        { icon: 'chat', path: [t('wa.chats')] },
        { icon: 'dots', path: ['⋮', t('wa.export')] },
        { icon: 'sliders', picks: [{ on: t('wa.allMessages'), off: t('wa.customRange') }] },
        { icon: 'folder', path: [t('wa.exportButton'), t('wa.zipHere')] },
      ],
      notes: [{ text: t('guide.pcNoMedia'), warn: true }],
    },
  ],
  instagram: (t) => {
    const notes = [{ text: t('guide.allChats') }, { text: t('guide.wait') }];
    return [
      { id: 'phone', label: t('guide.phone'), on: isPhone, steps: meta(t, [t('meta.profile'), '☰'], 'Instagram'), notes },
      { id: 'pc', label: 'PC', on: () => true, steps: meta(t, ['instagram.com', t('wa.more'), t('meta.settings')], 'Instagram'), notes },
    ];
  },
  // L'export se demande depuis Facebook : messenger.com a fermé en avril 2026.
  messenger: (t) => {
    const settings = [t('meta.settingsPrivacy'), t('meta.settings')];
    const notes = [{ text: t('guide.encrypted'), warn: true }, { text: t('guide.allChats') }, { text: t('guide.wait') }];
    return [
      { id: 'phone', label: t('guide.phone'), on: isPhone, steps: meta(t, ['Facebook', '☰', ...settings], 'Facebook'), notes },
      { id: 'pc', label: 'PC', on: () => true, steps: meta(t, ['facebook.com', t('meta.profilePhoto'), ...settings], 'Facebook'), notes },
    ];
  },
};

function Step({ n, step }) {
  return (
    <li className="guide-step">
      <span className="guide-icon">
        <Icon name={step.icon} />
        <b>{n}</b>
      </span>
      <div className="guide-body">
        {step.path && (
          <div className="guide-path">
            {step.path.map((p, i) => (
              <span key={i} className="crumb">
                {p}
              </span>
            ))}
          </div>
        )}
        {step.picks && (
          <div className="guide-picks">
            {step.picks.map((p) => (
              <span key={p.on} className="pick">
                <span className="pick-on">✓ {p.on}</span>
                {p.off && <span className="pick-off">{p.off}</span>}
                {p.note && <span className="pick-note">{p.note}</span>}
              </span>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export default function ExportGuide({ app, onBack, onLoaded }) {
  const t = useT();
  const variants = GUIDES[app](t);
  const [chosen, setChosen] = useState(() => variants.find((v) => v.on()).id);
  const { id: current, steps, notes = [] } = variants.find((v) => v.id === chosen);

  return (
    <div className="stack">
      <div className="guide-head">
        <button type="button" className="back" onClick={onBack} aria-label={t('back')}>
          ‹
        </button>
        <AppGlyph id={app} />
        <h2 className="grow">{APPS[app].name}</h2>
      </div>

      <div className="seg" role="tablist">
        {variants.map(({ id, label }) => (
          <button key={id} type="button" role="tab" aria-selected={id === current} className={id === current ? 'on' : ''} onClick={() => setChosen(id)}>
            {label}
          </button>
        ))}
      </div>

      <ol className="guide">
        {steps.map((s, i) => (
          <Step key={`${current}-${i}`} n={i + 1} step={s} />
        ))}
      </ol>

      {notes.map((n) => (
        <p key={n.text} className={`guide-note${n.warn ? ' warn' : ''}`}>
          {n.text}
        </p>
      ))}

      <div className="one-conv">
        <span>1</span> {t('guide.onePerGame')}
      </div>

      <Import onLoaded={onLoaded} label={t(app === 'whatsapp' ? 'guide.importZip' : 'guide.importMeta')} />
    </div>
  );
}
