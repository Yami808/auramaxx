// Titre, description et présentation du site par langue. Partagé par le serveur (balises lues par Google et les
// aperçus de lien) et l'interface (texte d'accueil) : pas d'import ici.
export const SEO = {
  fr: {
    locale: 'fr_FR',
    title: 'Auramaxx : qui a envoyé ce message ?',
    description:
      'Importe un groupe WhatsApp, Instagram, Messenger, Telegram, Snapchat ou Discord. Le jeu en tire les messages les plus drôles, et chacun devine leur auteur.',
    heading: 'Qui a envoyé ce message ?',
    intro:
      'Importe votre conversation de groupe. Le jeu en tire les messages, photos et vidéos qui vous ont le plus fait rire, et chacun devine qui les a envoyés.',
    privacy: 'Gratuit et sans compte. La conversation reste dans ton navigateur, seuls les passages joués sont envoyés, puis effacés. Avec Discord, elle passe d’abord par notre serveur, sans y être gardée.',
  },
  en: {
    locale: 'en_US',
    title: 'Auramaxx: who sent that message?',
    description:
      'Import a WhatsApp, Instagram, Messenger, Telegram, Snapchat or Discord group chat. The game picks the funniest messages, everyone guesses who sent them.',
    heading: 'Who sent that message?',
    intro:
      'Import your group chat. The game picks out the messages, photos and videos that made you laugh the most, and everyone guesses who sent them.',
    privacy: 'Free, no account needed. The chat stays in your browser: only the parts you play are sent, then deleted. With Discord, it first passes through our server, without being kept there.',
  },
  de: {
    locale: 'de_DE',
    title: 'Auramaxx: Wer hat das geschrieben?',
    description:
      'Importiere einen Chat aus WhatsApp, Instagram, Messenger, Telegram, Snapchat oder Discord. Das Spiel zeigt die lustigsten Nachrichten, alle raten den Absender.',
    heading: 'Wer hat das geschrieben?',
    intro:
      'Importiere euren Gruppenchat. Das Spiel sucht die Nachrichten, Fotos und Videos heraus, über die ihr am meisten gelacht habt, und alle raten, von wem sie sind.',
    privacy: 'Kostenlos und ohne Konto. Der Chat bleibt in deinem Browser: Nur die gespielten Ausschnitte werden gesendet und danach gelöscht. Bei Discord läuft er zuerst über unseren Server, ohne dort gespeichert zu werden.',
  },
  es: {
    locale: 'es_ES',
    title: 'Auramaxx: ¿quién envió este mensaje?',
    description:
      'Importa un chat de WhatsApp, Instagram, Messenger, Telegram, Snapchat o Discord. El juego elige los mensajes más graciosos y cada uno adivina quién los envió.',
    heading: '¿Quién envió este mensaje?',
    intro:
      'Importa vuestro chat de grupo. El juego elige los mensajes, fotos y vídeos que más os hicieron reír, y cada uno adivina quién los envió.',
    privacy: 'Gratis y sin cuenta. El chat se queda en tu navegador: solo se envían los fragmentos de la partida, y luego se borran. Con Discord, pasa antes por nuestro servidor, sin guardarse allí.',
  },
  it: {
    locale: 'it_IT',
    title: 'Auramaxx: chi ha mandato questo messaggio?',
    description:
      'Importa una chat di WhatsApp, Instagram, Messenger, Telegram, Snapchat o Discord. Il gioco sceglie i messaggi più divertenti e ognuno indovina l’autore.',
    heading: 'Chi ha mandato questo messaggio?',
    intro:
      'Importa la vostra chat di gruppo. Il gioco sceglie i messaggi, le foto e i video che vi hanno fatto più ridere, e ognuno indovina chi li ha mandati.',
    privacy: 'Gratis e senza account. La chat resta nel tuo browser: vengono inviate solo le parti giocate, poi cancellate. Con Discord passa prima dal nostro server, senza essere conservata.',
  },
  pt: {
    locale: 'pt_BR',
    title: 'Auramaxx: quem mandou essa mensagem?',
    description:
      'Importe um grupo do WhatsApp, Instagram, Messenger, Telegram, Snapchat ou Discord. O jogo escolhe as mensagens mais engraçadas e cada um adivinha o autor.',
    heading: 'Quem mandou essa mensagem?',
    intro:
      'Importe a conversa do grupo. O jogo escolhe as mensagens, fotos e vídeos que mais fizeram vocês rirem, e cada um adivinha quem mandou.',
    privacy: 'Grátis e sem conta. A conversa fica no seu navegador: só os trechos jogados são enviados e depois apagados. Com o Discord, ela passa primeiro pelo nosso servidor, sem ficar guardada lá.',
  },
  ru: {
    locale: 'ru_RU',
    title: 'Auramaxx: кто это написал?',
    description:
      'Импортируй чат из WhatsApp, Instagram, Messenger, Telegram, Snapchat или Discord. Игра выберет самые смешные сообщения, а друзья угадают, кто их отправил.',
    heading: 'Кто это написал?',
    intro:
      'Импортируй ваш групповой чат. Игра выберет сообщения, фото и видео, над которыми вы смеялись больше всего, а каждый угадает, кто их отправил.',
    privacy: 'Бесплатно и без аккаунта. Чат остаётся в твоём браузере: отправляются только фрагменты для игры, потом они удаляются. При импорте из Discord он сначала проходит через наш сервер, но там не сохраняется.',
  },
};

// Langue d'une adresse d'accueil (« /de » → « de »), sinon null.
export const langFromPath = (path) => {
  const id = path.match(/^\/([a-z]{2})\/?$/)?.[1];
  return Object.hasOwn(SEO, id ?? '') ? id : null;
};
