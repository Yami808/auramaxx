import { useT } from '../i18n.js';

// Adresse de contact de l'éditeur, fixée au build (VITE_CONTACT dans render.yaml ou .env). Ligne masquée si absente.
const CONTACT = import.meta.env.VITE_CONTACT?.trim() || null;

// Hébergeur (obligatoire dans les mentions légales, art. 6-III de la LCEN).
const HOST = 'Render Services, Inc. — 525 Brannan Street, Suite 300, San Francisco, CA 94107, USA — render.com';

// Texte dans chaque langue de l'interface (repli sur l'anglais pour une langue ajoutée plus tard).
const TEXTS = {
  fr: {
    title: 'Confidentialité & mentions légales',
    intro: 'Auramaxx est un jeu gratuit, sans publicité, sans compte et sans cookie. En résumé : ta conversation reste dans ton navigateur, et le peu qui part sur le serveur est oublié à la fin de la partie.',
    sections: [
      {
        title: 'Ce qui arrive à la conversation importée',
        items: [
          'Elle est lue et analysée uniquement dans le navigateur de la personne qui l’importe (l’hôte). Elle n’est jamais envoyée en entier.',
          'Au lancement, seuls les messages choisis pour les manches partent sur le serveur : leur texte, quelques messages autour pour le contexte, les réactions, les noms des participants, et les photos, vidéos, GIF, stickers et messages vocaux retenus.',
          'Ces données restent en mémoire vive, jamais écrites sur disque ni dans une base de données. Elles sont effacées à la fin de la partie, quand l’hôte quitte le salon, ou environ 10 minutes après sa déconnexion.',
          'Les photos sont recompressées et les vidéos nettoyées dans le navigateur avant l’envoi : position GPS, appareil et autres métadonnées sont retirés.',
          'Pendant une manche, les joueurs ne reçoivent que ce qui s’affiche à l’écran ; la réponse n’arrive qu’à la révélation.',
          'Exception, l’import depuis Discord : notre bot lit les derniers messages du salon choisi (10 000 au plus), qui passent par notre serveur jusqu’au navigateur de l’hôte sans y être gardés. Discord nous transmet l’identifiant de l’hôte, son pseudo et ses serveurs, seulement pour vérifier ses droits. Le bot reste sur le serveur Discord jusqu’à ce qu’un admin l’en retire.',
        ],
      },
      {
        title: 'Ce qui est gardé dans ton navigateur',
        items: [
          'Ton prénom de jeu, le thème, la langue et le volume choisis, pour ne pas les redemander.',
          'Ta place dans le salon, le temps de l’onglet, pour revenir après un rechargement.',
          'Chez l’hôte : la liste des manches déjà jouées sur une conversation (date et auteur, pas le texte), pour varier les parties.',
          'Rien de tout ça n’est un cookie ni n’est envoyé à quiconque. Tu peux l’effacer en vidant les données du site dans ton navigateur.',
        ],
      },
      {
        title: 'Ce qui n’existe pas',
        items: [
          'Aucun cookie, aucune mesure d’audience, aucune publicité, aucun service tiers chargé par la page, sauf le lecteur d’Instagram, chargé automatiquement quand une manche montre un réel : Meta voit alors ton adresse IP et peut déposer ses propres cookies. Notre serveur demande aussi à Instagram la durée de ces réels, sans rien transmettre sur les joueurs.',
          'Ton adresse IP sert seulement, en mémoire, à limiter les abus (création de salons, codes essayés) ; elle n’est pas conservée. L’hébergeur peut garder des journaux techniques selon sa propre politique.',
        ],
      },
      {
        title: 'Règles d’utilisation',
        items: [
          'N’importe que des conversations auxquelles tu participes, et joue avec des personnes qui en font partie ou qui sont d’accord pour voir leurs messages.',
          'Le jeu est fourni tel quel, sans garantie. Chacun reste responsable des contenus qu’il importe.',
        ],
      },
      {
        title: 'Tes droits',
        items: [
          'Comme rien n’est conservé après la partie, il n’y a en pratique aucune donnée te concernant à consulter ou supprimer. Pour toute question, écris à l’éditeur. Tu peux aussi saisir la CNIL (cnil.fr).',
        ],
      },
    ],
    legal: 'Mentions légales',
    editor: 'Éditeur : site personnel non commercial, édité par un particulier.',
    contact: 'Contact',
    host: 'Hébergeur',
    region: 'Serveur situé à Francfort (Union européenne).',
  },
  en: {
    title: 'Privacy & legal notice',
    intro: 'Auramaxx is a free game with no ads, no account and no cookies. In short: your chat stays in your browser, and the little that reaches the server is forgotten when the game ends.',
    sections: [
      {
        title: 'What happens to the imported chat',
        items: [
          'It is read and analysed only in the browser of the person who imports it (the host). It is never sent in full.',
          'When the game starts, only the messages picked for the rounds go to the server: their text, a few surrounding messages for context, reactions, participant names, and the selected photos, videos, GIFs, stickers and voice messages.',
          'This data stays in memory only, never written to disk or to a database. It is erased when the game ends, when the host leaves the room, or about 10 minutes after they disconnected.',
          'Photos are re-compressed and videos cleaned in the browser before upload: GPS position, device and other metadata are removed.',
          'During a round, players only receive what is shown on screen; the answer only arrives at the reveal.',
          'Exception, importing from Discord: our bot reads the latest messages of the chosen channel (10,000 at most), which pass through our server to the host’s browser without being kept there. Discord gives us the host’s ID, username and servers, only to check their permissions. The bot stays on the Discord server until an admin removes it.',
        ],
      },
      {
        title: 'What is kept in your browser',
        items: [
          'Your player name, chosen theme, language and volume, so you are not asked again.',
          'Your seat in the room, for as long as the tab is open, to get back in after a reload.',
          'For the host: the rounds already played on a chat (date and author, not the text), to vary the games.',
          'None of this is a cookie or sent to anyone. You can erase it by clearing this site’s data in your browser.',
        ],
      },
      {
        title: 'What does not exist',
        items: [
          'No cookies, no analytics, no ads, no third-party service loaded by the page, except Instagram’s player, loaded automatically when a round shows a reel: Meta then sees your IP address and may set its own cookies. Our server also asks Instagram how long these reels are, without passing on anything about the players.',
          'Your IP address is only used, in memory, to limit abuse (room creation, codes tried); it is not stored. The hosting provider may keep technical logs under its own policy.',
        ],
      },
      {
        title: 'Rules of use',
        items: [
          'Only import chats you are part of, and play with people who are in them or who agree to see their messages.',
          'The game is provided as is, without warranty. Everyone is responsible for the content they import.',
        ],
      },
      {
        title: 'Your rights',
        items: [
          'Since nothing is kept after the game, there is in practice no data about you to access or delete. For any question, write to the publisher. You can also contact your data protection authority (in France, the CNIL: cnil.fr).',
        ],
      },
    ],
    legal: 'Legal notice',
    editor: 'Publisher: personal, non-commercial website run by a private individual.',
    contact: 'Contact',
    host: 'Hosting',
    region: 'Server located in Frankfurt (European Union).',
  },
  de: {
    title: 'Datenschutz & Impressum',
    intro: 'Auramaxx ist ein kostenloses Spiel ohne Werbung, ohne Konto und ohne Cookies. Kurz gesagt: Dein Chat bleibt in deinem Browser, und das Wenige, das auf den Server gelangt, wird am Ende des Spiels vergessen.',
    sections: [
      {
        title: 'Was mit dem importierten Chat passiert',
        items: [
          'Er wird nur im Browser der Person gelesen und ausgewertet, die ihn importiert (der Host). Er wird nie vollständig verschickt.',
          'Beim Start gehen nur die für die Runden ausgewählten Nachrichten an den Server: ihr Text, ein paar Nachrichten davor und danach als Kontext, Reaktionen, die Namen der Teilnehmer sowie die ausgewählten Fotos und Videos.',
          'Diese Daten bleiben nur im Arbeitsspeicher, sie werden nie auf eine Festplatte oder in eine Datenbank geschrieben. Sie werden gelöscht, wenn das Spiel endet, wenn der Host den Raum verlässt, oder etwa 10 Minuten nachdem seine Verbindung abgebrochen ist.',
          'Fotos werden vor dem Hochladen im Browser neu komprimiert und Videos bereinigt: GPS-Position, Gerät und andere Metadaten werden entfernt.',
          'Während einer Runde erhalten die Spieler nur, was auf dem Bildschirm zu sehen ist; die Antwort kommt erst bei der Auflösung.',
          'Ausnahme, der Import aus Discord: Unser Bot liest die letzten Nachrichten des gewählten Kanals (höchstens 10.000), die über unseren Server zum Browser des Hosts laufen, ohne dort gespeichert zu werden. Discord übermittelt uns die ID, den Nutzernamen und die Server des Hosts, nur um seine Rechte zu prüfen. Der Bot bleibt auf dem Discord-Server, bis ein Admin ihn entfernt.',
        ],
      },
      {
        title: 'Was in deinem Browser gespeichert wird',
        items: [
          'Dein Spielername, das gewählte Design, die Sprache und die Lautstärke, damit du nicht erneut gefragt wirst.',
          'Dein Platz im Raum, solange der Tab offen ist, um nach einem Neuladen zurückzukommen.',
          'Beim Host: die bereits gespielten Runden eines Chats (Datum und Absender, nicht der Text), damit die Spiele abwechslungsreich bleiben.',
          'Nichts davon ist ein Cookie oder wird an jemanden gesendet. Du kannst es löschen, indem du die Daten dieser Website in deinem Browser löschst.',
        ],
      },
      {
        title: 'Was es nicht gibt',
        items: [
          'Keine Cookies, keine Besucherstatistik, keine Werbung, keine Dienste von Drittanbietern auf der Seite, außer dem Instagram-Player, der automatisch geladen wird, wenn eine Runde ein Reel zeigt: Meta sieht dann deine IP-Adresse und kann eigene Cookies setzen. Unser Server fragt außerdem bei Instagram die Länge dieser Reels ab, ohne etwas über die Spieler zu übermitteln.',
          'Deine IP-Adresse wird nur im Arbeitsspeicher genutzt, um Missbrauch zu begrenzen (Erstellen von Räumen, ausprobierte Codes); sie wird nicht gespeichert. Der Hoster kann nach seinen eigenen Richtlinien technische Protokolle führen.',
        ],
      },
      {
        title: 'Nutzungsregeln',
        items: [
          'Importiere nur Chats, an denen du teilnimmst, und spiele mit Personen, die darin vorkommen oder damit einverstanden sind, ihre Nachrichten zu sehen.',
          'Das Spiel wird ohne Gewähr bereitgestellt, so wie es ist. Jeder ist für die Inhalte verantwortlich, die er importiert.',
        ],
      },
      {
        title: 'Deine Rechte',
        items: [
          'Da nach dem Spiel nichts aufbewahrt wird, gibt es praktisch keine Daten über dich, die du einsehen oder löschen lassen könntest. Bei Fragen schreib dem Betreiber. Du kannst dich auch an deine Datenschutzbehörde wenden (in Frankreich die CNIL: cnil.fr).',
        ],
      },
    ],
    legal: 'Impressum',
    editor: 'Betreiber: private, nicht kommerzielle Website einer Privatperson.',
    contact: 'Kontakt',
    host: 'Hosting',
    region: 'Server in Frankfurt (Europäische Union).',
  },
  es: {
    title: 'Privacidad y aviso legal',
    intro: 'Auramaxx es un juego gratuito, sin publicidad, sin cuenta y sin cookies. En resumen: tu chat se queda en tu navegador, y lo poco que llega al servidor se olvida al terminar la partida.',
    sections: [
      {
        title: 'Qué pasa con el chat importado',
        items: [
          'Solo se lee y se analiza en el navegador de la persona que lo importa (el anfitrión). Nunca se envía completo.',
          'Al empezar, solo los mensajes elegidos para las rondas van al servidor: su texto, algunos mensajes de alrededor como contexto, las reacciones, los nombres de los participantes y las fotos y vídeos seleccionados.',
          'Estos datos solo se guardan en memoria, nunca en disco ni en una base de datos. Se borran al terminar la partida, cuando el anfitrión sale de la sala o unos 10 minutos después de que se desconecte.',
          'Las fotos se recomprimen y los vídeos se limpian en el navegador antes de enviarlos: se eliminan la ubicación GPS, el dispositivo y otros metadatos.',
          'Durante una ronda, los jugadores solo reciben lo que se ve en pantalla; la respuesta llega solo en la revelación.',
          'Excepción, la importación desde Discord: nuestro bot lee los últimos mensajes del canal elegido (10 000 como máximo), que pasan por nuestro servidor hasta el navegador del anfitrión sin guardarse allí. Discord nos transmite el identificador, el nombre de usuario y los servidores del anfitrión, solo para comprobar sus permisos. El bot sigue en el servidor de Discord hasta que un admin lo retire.',
        ],
      },
      {
        title: 'Qué se guarda en tu navegador',
        items: [
          'Tu nombre de jugador, el tema, el idioma y el volumen elegidos, para no volver a pedírtelos.',
          'Tu sitio en la sala, mientras la pestaña esté abierta, para volver tras recargar la página.',
          'En el anfitrión: las rondas ya jugadas de un chat (fecha y autor, no el texto), para variar las partidas.',
          'Nada de esto es una cookie ni se envía a nadie. Puedes borrarlo eliminando los datos de este sitio en tu navegador.',
        ],
      },
      {
        title: 'Lo que no existe',
        items: [
          'Ni cookies, ni estadísticas de visitas, ni publicidad, ni servicios de terceros cargados por la página, salvo el reproductor de Instagram, que se carga automáticamente cuando una ronda muestra un reel: Meta ve entonces tu dirección IP y puede instalar sus propias cookies. Nuestro servidor también pregunta a Instagram la duración de esos reels, sin transmitir nada sobre los jugadores.',
          'Tu dirección IP solo se usa en memoria para limitar abusos (creación de salas, códigos probados); no se guarda. El proveedor de alojamiento puede conservar registros técnicos según su propia política.',
        ],
      },
      {
        title: 'Normas de uso',
        items: [
          'Importa solo chats en los que participas y juega con personas que forman parte de ellos o que están de acuerdo en ver sus mensajes.',
          'El juego se ofrece tal cual, sin garantía. Cada persona es responsable del contenido que importa.',
        ],
      },
      {
        title: 'Tus derechos',
        items: [
          'Como no se guarda nada después de la partida, en la práctica no hay datos tuyos que consultar ni borrar. Para cualquier pregunta, escribe al editor. También puedes dirigirte a tu autoridad de protección de datos (en Francia, la CNIL: cnil.fr).',
        ],
      },
    ],
    legal: 'Aviso legal',
    editor: 'Editor: sitio web personal y no comercial gestionado por un particular.',
    contact: 'Contacto',
    host: 'Alojamiento',
    region: 'Servidor ubicado en Fráncfort (Unión Europea).',
  },
  it: {
    title: 'Privacy e note legali',
    intro: 'Auramaxx è un gioco gratuito, senza pubblicità, senza account e senza cookie. In breve: la tua chat resta nel tuo browser, e il poco che arriva al server viene dimenticato a fine partita.',
    sections: [
      {
        title: 'Cosa succede alla chat importata',
        items: [
          'Viene letta e analizzata solo nel browser di chi la importa (l’host). Non viene mai inviata per intero.',
          'All’avvio, al server arrivano solo i messaggi scelti per i round: il loro testo, alcuni messaggi vicini come contesto, le reazioni, i nomi dei partecipanti e le foto e i video selezionati.',
          'Questi dati restano solo in memoria, mai scritti su disco o in un database. Vengono cancellati a fine partita, quando l’host lascia la stanza o circa 10 minuti dopo la sua disconnessione.',
          'Le foto vengono ricompresse e i video ripuliti nel browser prima dell’invio: posizione GPS, dispositivo e altri metadati vengono rimossi.',
          'Durante un round, i giocatori ricevono solo ciò che appare sullo schermo; la risposta arriva solo alla rivelazione.',
          'Eccezione, l’importazione da Discord: il nostro bot legge gli ultimi messaggi del canale scelto (10.000 al massimo), che passano dal nostro server al browser dell’host senza essere conservati. Discord ci trasmette l’identificativo, il nome utente e i server dell’host, solo per verificarne i permessi. Il bot resta sul server Discord finché un admin non lo rimuove.',
        ],
      },
      {
        title: 'Cosa viene salvato nel tuo browser',
        items: [
          'Il tuo nome di gioco, il tema, la lingua e il volume scelti, per non chiederteli di nuovo.',
          'Il tuo posto nella stanza, finché la scheda è aperta, per rientrare dopo un ricaricamento.',
          'Per l’host: i round già giocati su una chat (data e autore, non il testo), per variare le partite.',
          'Niente di tutto questo è un cookie né viene inviato a qualcuno. Puoi cancellarlo eliminando i dati di questo sito nel browser.',
        ],
      },
      {
        title: 'Cosa non esiste',
        items: [
          'Nessun cookie, nessuna statistica sulle visite, nessuna pubblicità, nessun servizio di terze parti caricato dalla pagina, tranne il player di Instagram, caricato automaticamente quando un round mostra un reel: Meta vede allora il tuo indirizzo IP e può installare i propri cookie. Il nostro server chiede inoltre a Instagram la durata di questi reel, senza trasmettere nulla sui giocatori.',
          'Il tuo indirizzo IP viene usato solo in memoria per limitare gli abusi (creazione di stanze, codici provati); non viene conservato. Il fornitore di hosting può conservare log tecnici secondo la propria politica.',
        ],
      },
      {
        title: 'Regole d’uso',
        items: [
          'Importa solo chat di cui fai parte e gioca con persone che ne fanno parte o che accettano di vedere i loro messaggi.',
          'Il gioco è fornito così com’è, senza garanzie. Ognuno è responsabile dei contenuti che importa.',
        ],
      },
      {
        title: 'I tuoi diritti',
        items: [
          'Poiché non viene conservato nulla dopo la partita, in pratica non ci sono dati che ti riguardano da consultare o cancellare. Per qualsiasi domanda, scrivi all’editore. Puoi anche rivolgerti alla tua autorità per la protezione dei dati (in Francia, la CNIL: cnil.fr).',
        ],
      },
    ],
    legal: 'Note legali',
    editor: 'Editore: sito personale e non commerciale gestito da un privato.',
    contact: 'Contatto',
    host: 'Hosting',
    region: 'Server situato a Francoforte (Unione europea).',
  },
  pt: {
    title: 'Privacidade e aviso legal',
    intro: 'Auramaxx é um jogo gratuito, sem publicidade, sem conta e sem cookies. Em resumo: a tua conversa fica no teu navegador, e o pouco que chega ao servidor é esquecido no fim do jogo.',
    sections: [
      {
        title: 'O que acontece à conversa importada',
        items: [
          'É lida e analisada apenas no navegador de quem a importa (o anfitrião). Nunca é enviada por inteiro.',
          'No início, só as mensagens escolhidas para as rondas vão para o servidor: o seu texto, algumas mensagens à volta para dar contexto, as reações, os nomes dos participantes e as fotos e vídeos selecionados.',
          'Estes dados ficam apenas em memória, nunca são gravados em disco nem numa base de dados. São apagados no fim do jogo, quando o anfitrião sai da sala ou cerca de 10 minutos depois de ele se desligar.',
          'As fotos são recomprimidas e os vídeos limpos no navegador antes do envio: a localização GPS, o aparelho e outros metadados são removidos.',
          'Durante uma ronda, os jogadores só recebem o que aparece no ecrã; a resposta só chega na revelação.',
          'Exceção, a importação do Discord: o nosso bot lê as últimas mensagens do canal escolhido (10 000 no máximo), que passam pelo nosso servidor até ao navegador do anfitrião sem lá ficarem guardadas. O Discord transmite-nos o identificador, o nome de utilizador e os servidores do anfitrião, só para verificar as suas permissões. O bot fica no servidor do Discord até um admin o remover.',
        ],
      },
      {
        title: 'O que fica guardado no teu navegador',
        items: [
          'O teu nome de jogador, o tema, a língua e o volume escolhidos, para não voltarmos a pedir.',
          'O teu lugar na sala, enquanto o separador estiver aberto, para voltares depois de recarregar a página.',
          'No anfitrião: as rondas já jogadas numa conversa (data e autor, não o texto), para variar os jogos.',
          'Nada disto é um cookie nem é enviado a ninguém. Podes apagá-lo limpando os dados deste site no teu navegador.',
        ],
      },
      {
        title: 'O que não existe',
        items: [
          'Nenhum cookie, nenhuma estatística de visitas, nenhuma publicidade, nenhum serviço de terceiros carregado pela página, exceto o leitor do Instagram, carregado automaticamente quando uma ronda mostra um reel: a Meta vê então o teu endereço IP e pode instalar os seus próprios cookies. O nosso servidor também pergunta ao Instagram a duração desses reels, sem transmitir nada sobre os jogadores.',
          'O teu endereço IP só é usado em memória para limitar abusos (criação de salas, códigos tentados); não é guardado. O fornecedor de alojamento pode manter registos técnicos segundo a sua própria política.',
        ],
      },
      {
        title: 'Regras de utilização',
        items: [
          'Importa só conversas em que participas e joga com pessoas que fazem parte delas ou que concordam em ver as suas mensagens.',
          'O jogo é fornecido tal como está, sem garantia. Cada um é responsável pelos conteúdos que importa.',
        ],
      },
      {
        title: 'Os teus direitos',
        items: [
          'Como nada é guardado depois do jogo, na prática não há dados teus para consultar ou apagar. Para qualquer pergunta, escreve ao editor. Também podes contactar a tua autoridade de proteção de dados (em França, a CNIL: cnil.fr).',
        ],
      },
    ],
    legal: 'Aviso legal',
    editor: 'Editor: site pessoal e não comercial gerido por um particular.',
    contact: 'Contacto',
    host: 'Alojamento',
    region: 'Servidor localizado em Frankfurt (União Europeia).',
  },
  ru: {
    title: 'Конфиденциальность и правовая информация',
    intro: 'Auramaxx — бесплатная игра без рекламы, без регистрации и без cookie. Коротко: твоя переписка остаётся в твоём браузере, а то немногое, что попадает на сервер, забывается в конце игры.',
    sections: [
      {
        title: 'Что происходит с импортированной перепиской',
        items: [
          'Она читается и анализируется только в браузере того, кто её импортирует (ведущего). Целиком она никогда не отправляется.',
          'При запуске на сервер уходят только сообщения, выбранные для раундов: их текст, несколько соседних сообщений для контекста, реакции, имена участников, а также выбранные фото и видео.',
          'Эти данные хранятся только в оперативной памяти и никогда не записываются на диск или в базу данных. Они удаляются в конце игры, когда ведущий выходит из комнаты, или примерно через 10 минут после его отключения.',
          'Перед отправкой фото пережимаются, а видео очищаются прямо в браузере: GPS-координаты, сведения об устройстве и другие метаданные удаляются.',
          'Во время раунда игроки получают только то, что видно на экране; ответ приходит только при раскрытии.',
          'Исключение — импорт из Discord: наш бот читает последние сообщения выбранного канала (не более 10 000), они проходят через наш сервер в браузер ведущего и там не сохраняются. Discord передаёт нам идентификатор, имя пользователя и список серверов ведущего только для проверки его прав. Бот остаётся на сервере Discord, пока администратор его не удалит.',
        ],
      },
      {
        title: 'Что хранится в твоём браузере',
        items: [
          'Твоё игровое имя, выбранные тема, язык и громкость, чтобы не спрашивать их снова.',
          'Твоё место в комнате, пока открыта вкладка, чтобы вернуться после перезагрузки страницы.',
          'У ведущего: уже сыгранные раунды по переписке (дата и автор, без текста), чтобы игры были разнообразнее.',
          'Ничего из этого не является cookie и никому не отправляется. Всё это можно стереть, удалив данные этого сайта в браузере.',
        ],
      },
      {
        title: 'Чего здесь нет',
        items: [
          'Никаких cookie, никакой статистики посещений, никакой рекламы, никаких сторонних сервисов на странице, кроме плеера Instagram, который загружается автоматически, когда в раунде показан рилс: тогда Meta видит твой IP-адрес и может сохранить свои cookie. Наш сервер также запрашивает у Instagram длительность этих рилсов, не передавая ничего об игроках.',
          'Твой IP-адрес используется только в памяти, чтобы ограничивать злоупотребления (создание комнат, перебор кодов); он не сохраняется. Хостинг-провайдер может вести технические журналы по своим правилам.',
        ],
      },
      {
        title: 'Правила использования',
        items: [
          'Импортируй только переписки, в которых участвуешь сам, и играй с людьми, которые в них есть или согласны, чтобы их сообщения показывали.',
          'Игра предоставляется «как есть», без каких-либо гарантий. Каждый сам отвечает за то, что импортирует.',
        ],
      },
      {
        title: 'Твои права',
        items: [
          'Поскольку после игры ничего не хранится, на практике нет данных о тебе, которые можно было бы запросить или удалить. С любыми вопросами пиши владельцу сайта. Также можно обратиться в орган по защите данных (во Франции — CNIL: cnil.fr).',
        ],
      },
    ],
    legal: 'Правовая информация',
    editor: 'Владелец: личный некоммерческий сайт частного лица.',
    contact: 'Контакт',
    host: 'Хостинг',
    region: 'Сервер находится во Франкфурте (Европейский союз).',
  },
};

export default function Legal({ lang, onBack }) {
  const t = useT();
  const x = TEXTS[lang] ?? TEXTS.en;
  return (
    <div className="stack legal">
      <div className="guide-head">
        <button type="button" className="back" onClick={onBack} aria-label={t('back')}>
          ‹
        </button>
        <h2 className="grow">{x.title}</h2>
      </div>
      <p className="muted">{x.intro}</p>
      {x.sections.map((s) => (
        <section key={s.title} className="card">
          <h3>{s.title}</h3>
          <ul>
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <section className="card">
        <h3>{x.legal}</h3>
        <p>{x.editor}</p>
        {CONTACT && (
          <p>
            {x.contact} : <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
          </p>
        )}
        <p>
          {x.host} : {HOST}
        </p>
        <p className="muted small">{x.region}</p>
      </section>
    </div>
  );
}
