import { useState } from 'react';
import { useT } from '../i18n.js';
import Discord from './Discord.jsx';
import Import from './Import.jsx';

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
  telegram: { name: 'Telegram', glyph: <path d="M20.5 4.5 3.5 11.2l5.2 2 2 6.3 3-3.6 4.3 3.1zM8.7 13.2l7.3-5-5.3 7z" /> },
  // Petit fantôme
  snapchat: { name: 'Snapchat', glyph: <path d="M6 19.5V10a6 6 0 0 1 12 0v9.5l-3-2-3 2-3-2zM10 10.2v.6M14 10.2v.6" /> },
  // Manette de jeu. Sans fichier : le bot lit le salon choisi (voir Discord.jsx).
  discord: { name: 'Discord', glyph: <path d="M7.5 6.5h9c2 0 4 6.5 4 9.2c0 2.2-2.6 2.6-3.8.8l-1.2-1.8h-7l-1.2 1.8c-1.2 1.8-3.8 1.4-3.8-.8 0-2.7 2-9.2 4-9.2zM8.8 9v3.2M7.2 10.6h3.2M15 9.6v.4M16.2 11.6v.4" /> },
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

// Étape : chemin de menus (`path`), suivi au besoin d'une précision (`then`), ou phrase (`text`), dans la langue choisie.
// `profile` : le compte à choisir dans l'export (Facebook et Instagram y sont souvent réunis).
const meta = (t, entry, profile) => [
  { path: [...entry, t('meta.accounts')] },
  { path: [t('meta.yourInfo'), t('meta.exportInfo'), t('meta.createExport'), profile, t('meta.toDevice')] },
  {
    text: t('guide.pickMeta', {
      messages: t('meta.messages'),
      all: t('meta.all'),
      allTime: t('meta.allTime'),
      quality: t('meta.mediaQuality'),
    }),
  },
  { path: [t('meta.start'), t('meta.notification'), t('meta.download')] },
];

// Chemins de menus vérifiés dans les pages d'aide de WhatsApp, Instagram, Facebook et Messenger, dans le code de Telegram Desktop et dans la page « Mes données » de Snapchat (décembre 2026).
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
        { path: [t('wa.chats'), t('wa.group')] },
        { path: [t('wa.export')] },
        { text: t('guide.pick', { on: t('wa.attach'), off: t('wa.noMedia') }) },
        { path: [t('wa.saveFiles')], then: `, ${t('wa.thenHere')}` },
      ],
    },
    {
      id: 'android',
      label: 'Android',
      on: isAndroid,
      steps: [
        { path: [t('wa.chats'), t('wa.group')] },
        { path: ['⋮', t('wa.more'), t('wa.export')] },
        { text: t('guide.pick', { on: t('wa.include'), off: t('wa.noMedia') }) },
        { path: [t('wa.saveZip')], then: ` (${t('wa.where')})` },
      ],
    },
    {
      id: 'pc',
      label: 'PC',
      on: () => true,
      // WhatsApp pour Windows et WhatsApp Web : l'export existe, mais toujours sans les médias.
      steps: [
        { path: [t('wa.chats'), t('wa.group')] },
        { path: ['⋮', t('wa.export')] },
        { text: t('guide.pick', { on: t('wa.allMessages'), off: t('wa.customRange') }) },
        { path: [t('wa.exportButton')], then: `, ${t('wa.zipHere')}` },
      ],
      notes: [{ text: t('guide.pcNoMedia'), warn: true }],
    },
  ],
  instagram: (t) => {
    const notes = [{ text: t('guide.allChats') }, { text: t('guide.wait') }, { text: t('guide.manyZips') }];
    return [
      { id: 'phone', label: t('guide.phone'), on: isPhone, steps: meta(t, [t('meta.profile'), '☰'], 'Instagram'), notes },
      { id: 'pc', label: 'PC', on: () => true, steps: meta(t, ['instagram.com', t('wa.more'), t('meta.settings')], 'Instagram'), notes },
    ];
  },
  // L'export se demande depuis Facebook : messenger.com a fermé en avril 2026.
  messenger: (t) => {
    const settings = [t('meta.settingsPrivacy'), t('meta.settings')];
    const notes = [{ text: t('guide.encrypted'), warn: true }, { text: t('guide.allChats') }, { text: t('guide.wait') }, { text: t('guide.manyZips') }];
    return [
      { id: 'phone', label: t('guide.phone'), on: isPhone, steps: meta(t, ['Facebook', '☰', ...settings], 'Facebook'), notes },
      { id: 'pc', label: 'PC', on: () => true, steps: meta(t, ['facebook.com', t('meta.profilePhoto'), ...settings], 'Facebook'), notes },
    ];
  },
  // Même tutoriel partout : seul Telegram Desktop (Windows, Mac, Linux) exporte. Libellés repris de translations.telegram.org.
  telegram: (t) => [
    {
      id: 'desktop',
      on: () => true,
      steps: [
        { text: t('tg.install') },
        { path: [t('wa.group'), '⋮', t('tg.export')] },
        {
          text: t('guide.pickTelegram', {
            photos: t('tg.photos'),
            videos: t('tg.videos'),
            voice: t('tg.voice'),
            round: t('tg.round'),
            stickers: t('tg.stickers'),
            gifs: t('tg.gifs'),
          }),
        },
        { path: [t('tg.format'), t('tg.json'), t('tg.start')] },
        { path: [t('tg.done')], then: `, ${t('tg.folderHere')}` },
      ],
      notes: [{ text: t('guide.telegramDesktop'), warn: true }, { text: t('guide.telegramWait') }],
    },
  ],
  // La même page web sur téléphone et sur ordinateur (l'app y mène aussi : Réglages › Mes données).
  snapchat: (t) => [
    {
      id: 'web',
      on: () => true,
      steps: [
        { path: ['accounts.snapchat.com', t('sc.myData')] },
        { text: t('guide.pickSnapchat', { json: t('sc.json'), user: t('sc.user'), history: t('sc.history'), media: t('sc.media'), next: t('sc.next') }) },
        { text: t('guide.snapchatDates', { submit: t('sc.submit') }) },
        { path: [t('sc.email'), t('sc.exports'), t('sc.download')] },
      ],
      notes: [
        { text: t('guide.snapchatSaved'), warn: true },
        { text: t('guide.allChats') },
        { text: t('guide.snapchatNames', { user: t('sc.user') }) },
        { text: t('guide.snapchatWait') },
      ],
    },
  ],
};

// Zone d'import sous le tutoriel. Telegram exporte un dossier (glisser un .zip de ce dossier marche aussi).
const IMPORTS = {
  whatsapp: { label: 'guide.importZip' },
  instagram: { label: 'guide.importMeta' },
  messenger: { label: 'guide.importMeta' },
  telegram: { label: 'guide.importTelegram', folder: true, hint: null },
  snapchat: { label: 'guide.importSnapchat', hint: '.zip · .json' },
};

function GuideHead({ app, onBack }) {
  const t = useT();
  return (
    <div className="guide-head">
      <button type="button" className="back" onClick={onBack} aria-label={t('back')}>
        ‹
      </button>
      <AppGlyph id={app} />
      <h2 className="grow">{APPS[app].name}</h2>
    </div>
  );
}

export default function ExportGuide({ app, onBack, onLoaded, discord }) {
  if (app !== 'discord') return <FileGuide app={app} onBack={onBack} onLoaded={onLoaded} />;
  return (
    <div className="stack">
      <GuideHead app={app} onBack={onBack} />
      {discord.settings && <Discord {...discord} onLoaded={onLoaded} />}
    </div>
  );
}

function FileGuide({ app, onBack, onLoaded }) {
  const t = useT();
  const variants = GUIDES[app](t);
  const [chosen, setChosen] = useState(() => variants.find((v) => v.on()).id);
  const { id: current, steps, notes = [] } = variants.find((v) => v.id === chosen);

  return (
    <div className="stack">
      <GuideHead app={app} onBack={onBack} />

      {variants.length > 1 && (
        <div className="seg" role="tablist">
          {variants.map(({ id, label }) => (
            <button key={id} type="button" role="tab" aria-selected={id === current} className={id === current ? 'on' : ''} onClick={() => setChosen(id)}>
              {label}
            </button>
          ))}
        </div>
      )}

      <ol className="guide">
        {steps.map((s, i) => (
          <li key={`${current}-${i}`}>{s.text ?? s.path.join('\u00a0› ') + (s.then ?? '')}</li>
        ))}
      </ol>

      {notes.map((n) => (
        <p key={n.text} className={n.warn ? 'guide-warn' : 'muted small'}>
          {n.text}
        </p>
      ))}

      <p className="one-conv">{t('guide.onePerGame')}</p>

      <Import onLoaded={onLoaded} {...IMPORTS[app]} label={t(IMPORTS[app].label)} />
    </div>
  );
}
