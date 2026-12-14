// Titre, description et présentation du site par langue. Partagé par le serveur (balises lues par Google et les
// aperçus de lien) et l'interface (texte d'accueil) : pas d'import ici.
export const SEO = {
  fr: {
    locale: 'fr_FR',
    title: 'Auramaxx : qui a envoyé ce message ?',
    description:
      'Importe une conversation de groupe WhatsApp, Instagram, Messenger ou Telegram. Le jeu en tire les messages les plus drôles, et chacun devine qui les a envoyés.',
    heading: 'Qui a envoyé ce message ?',
    intro:
      'Importe votre conversation de groupe. Le jeu en tire les messages, photos et vidéos qui vous ont le plus fait rire, et chacun devine qui les a envoyés.',
    privacy: 'Gratuit et sans compte. La conversation reste dans ton navigateur, seuls les passages joués sont envoyés, puis effacés.',
  },
  en: {
    locale: 'en_US',
    title: 'Auramaxx: who sent that message?',
    description:
      'Import a WhatsApp, Instagram, Messenger or Telegram group chat. The game picks out the funniest messages, and everyone guesses who sent them.',
    heading: 'Who sent that message?',
    intro:
      'Import your group chat. The game picks out the messages, photos and videos that made you laugh the most, and everyone guesses who sent them.',
    privacy: 'Free, no account needed. The chat stays in your browser: only the parts you play are sent, then deleted.',
  },
  de: {
    locale: 'de_DE',
    title: 'Auramaxx: Wer hat das geschrieben?',
    description:
      'Importiere einen Gruppenchat aus WhatsApp, Instagram, Messenger oder Telegram. Das Spiel sucht die lustigsten Nachrichten und alle raten, von wem sie sind.',
    heading: 'Wer hat das geschrieben?',
    intro:
      'Importiere euren Gruppenchat. Das Spiel sucht die Nachrichten, Fotos und Videos heraus, über die ihr am meisten gelacht habt, und alle raten, von wem sie sind.',
    privacy: 'Kostenlos und ohne Konto. Der Chat bleibt in deinem Browser: Nur die gespielten Ausschnitte werden gesendet und danach gelöscht.',
  },
  es: {
    locale: 'es_ES',
    title: 'Auramaxx: ¿quién envió este mensaje?',
    description:
      'Importa un chat de grupo de WhatsApp, Instagram, Messenger o Telegram. El juego elige los mensajes más graciosos y cada uno adivina quién los envió.',
    heading: '¿Quién envió este mensaje?',
    intro:
      'Importa vuestro chat de grupo. El juego elige los mensajes, fotos y vídeos que más os hicieron reír, y cada uno adivina quién los envió.',
    privacy: 'Gratis y sin cuenta. El chat se queda en tu navegador: solo se envían los fragmentos de la partida, y luego se borran.',
  },
  it: {
    locale: 'it_IT',
    title: 'Auramaxx: chi ha mandato questo messaggio?',
    description:
      'Importa una chat di gruppo di WhatsApp, Instagram, Messenger o Telegram. Il gioco sceglie i messaggi più divertenti e ognuno indovina chi li ha mandati.',
    heading: 'Chi ha mandato questo messaggio?',
    intro:
      'Importa la vostra chat di gruppo. Il gioco sceglie i messaggi, le foto e i video che vi hanno fatto più ridere, e ognuno indovina chi li ha mandati.',
    privacy: 'Gratis e senza account. La chat resta nel tuo browser: vengono inviate solo le parti giocate, poi cancellate.',
  },
  pt: {
    locale: 'pt_BR',
    title: 'Auramaxx: quem mandou essa mensagem?',
    description:
      'Importe uma conversa de grupo do WhatsApp, Instagram, Messenger ou Telegram. O jogo escolhe as mensagens mais engraçadas e cada um adivinha quem mandou.',
    heading: 'Quem mandou essa mensagem?',
    intro:
      'Importe a conversa do grupo. O jogo escolhe as mensagens, fotos e vídeos que mais fizeram vocês rirem, e cada um adivinha quem mandou.',
    privacy: 'Grátis e sem conta. A conversa fica no seu navegador: só os trechos jogados são enviados e depois apagados.',
  },
  ru: {
    locale: 'ru_RU',
    title: 'Auramaxx: кто это написал?',
    description:
      'Импортируй групповой чат из WhatsApp, Instagram, Messenger или Telegram. Игра выберет самые смешные сообщения, а друзья угадают, кто их отправил.',
    heading: 'Кто это написал?',
    intro:
      'Импортируй ваш групповой чат. Игра выберет сообщения, фото и видео, над которыми вы смеялись больше всего, а каждый угадает, кто их отправил.',
    privacy: 'Бесплатно и без аккаунта. Чат остаётся в твоём браузере: отправляются только фрагменты для игры, потом они удаляются.',
  },
};

// Langue d'une adresse d'accueil (« /de » → « de »), sinon null.
export const langFromPath = (path) => {
  const id = path.match(/^\/([a-z]{2})\/?$/)?.[1];
  return Object.hasOwn(SEO, id ?? '') ? id : null;
};
