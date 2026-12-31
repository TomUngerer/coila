/**
 * The privacy policy and the terms, in both languages. Kept out of i18n.ts, which every screen loads.
 * They describe what the app really does: change them with it (what's stored, who sees it, which services get data),
 * and move UPDATED on.
 */
export type Section = { title: string; body: (string | string[])[] };
type Both = { en: Section[]; fr: Section[] };

export const UPDATED = { en: "31 December 2026", fr: "31 décembre 2026" };
export const CONTACT = "hello@coila.app";

export const PRIVACY: Both = {
  en: [
    { title: "In short", body: [
      "Coilà keeps what you tell it so it can show you your coffees and where you had them, and show them to the friends you choose. No ads, no trackers, and your data isn't sold.",
      `Coilà is run by Tom Ungerer, an individual in Marseille, France, who is responsible for your data. Write to ${CONTACT} about anything here.`,
    ] },
    { title: "What Coilà keeps", body: [
      [
        "Your account: email address, password (scrambled, so nobody can read it), name, username, date of birth, language and city.",
        "If you add them: a photo, your gender.",
        "Your visits: the places you check in to (or what you call somewhere that isn't on the map), when, who was with you, and the coffees you log, with whether each was to go. Coilà works out your usual coffee from them, for you alone. If you choose your usual coffees yourself, only you see those too.",
        "The places you like, don't like or have tried, and the cafés where you liked a coffee or didn't.",
        "Your friends, friend groups, invitations, notifications, and when you last sent a friend a cheers.",
        "Places and coffees you add, the changes you suggest or make, and whether you have the Coilà bean. Your coffee beans are worked out from them and from your visits.",
        "If you allow notifications: the address your browser gives us to reach your phone.",
      ],
    ] },
    { title: "Your location", body: [
      "Coilà only uses your location if you allow it, and only while the app is open. It's used to show what's near you.",
      "If “a friend is having a coffee near you” alerts are on, Coilà also keeps the last place the app was open, rounded to about 100 metres. Only the latest one is kept, it's ignored after two hours, it's never shown to anyone, and turning the alerts off deletes it.",
    ] },
    { title: "Who sees what", body: [
      [
        "Anyone with an account: your username, name, photo, friends, Coilà bean and golden coffee bean if you have them, and the places you like or don't like.",
        "Your friends, and people you add to a visit: where you were (with the name you gave it, if it isn't on the map), when, with whom and what you drank, and the coffees you liked there. Friends nearby can be told when you log a coffee.",
        "Anyone with your personal invite link, even without an account: your first name, username and photo, so they know who's inviting them. The link's preview in a chat shows your first name. You can replace the link whenever you like.",
        "Coilà's admins: the places and coffees you add or correct, with your username, so they can check them.",
        "Only you: private visits, your email address, date of birth and gender.",
      ],
      "Ninja mode, in Settings, hides all your visits from everyone else, past ones too, for as long as it's on. If someone adds you to their visit, only they can see you were there. The places you like, and invitations you send, accept or turn down, still show. If you accept an invitation, whoever sent it is told if you change your mind, and when you get there, unless that visit is private or ninja mode is on.",
      "A place's page also tells everyone how many visits and visitors it has had: numbers only, never who. Private visits and people in ninja mode aren't counted.",
      "A friend is someone you've accepted and who has accepted you. Sending your personal invite link is accepting in advance whoever signs up with it, and signing up with one is accepting whoever sent it. The person who runs Coilà can access the database to keep it working, fix problems and answer requests.",
    ] },
    { title: "Why we're allowed to", body: [
      [
        "To give you the service you signed up for: your account, visits, coffees and friends.",
        "Because you agreed: your location, notifications, and your optional details. You can change your mind at any time by turning them off or deleting them.",
        "Because we have a fair reason to: keeping Coilà secure and working.",
      ],
      "What you log is your choice, and it's never used for advertising or to make decisions about you.",
    ] },
    { title: "Services Coilà relies on", body: [
      [
        "Convex stores the data, in Ireland.",
        "Cloudflare delivers the website.",
        "Resend sends the account emails.",
        "Google, only if you choose Continue with Google: it confirms who you are and gives Coilà your name and email address.",
        "OpenStreetMap provides the maps, and finds addresses when you add a place.",
        "Adobe Fonts provides some of the lettering.",
        "Google, Apple or Mozilla carry notifications to your phone, depending on your browser.",
      ],
      "Each gets only what its job needs, such as your internet address when a map or a font loads. Some are American companies, so some data may be handled outside the European Union, under the safeguards European law asks for.",
      "Links to maps, taxis, transport and Instagram open those services, which have their own rules.",
    ] },
    { title: "On your phone", body: [
      "Coilà keeps you signed in and saves a copy of your screens on your phone, so it works without signal. Signing out clears your personal data. Coilà uses no advertising or tracking cookies.",
      "The coffee on Today moves when you tilt your phone. That stays on your phone: the movement is never saved or sent.",
    ] },
    { title: "How long", body: [
      "Your data is kept for as long as you have an account. You can delete a visit or a coffee whenever you like.",
      "Settings › My account › Delete my account removes your profile straight away, and everything you logged shortly after. Places, coffees, corrections and crawls you added stay, without your name; your coffee beans go. The scrambled password stays too, no longer linked to a name or an email address. Copies can remain for a while in our services' backups and logs.",
    ] },
    { title: "Your rights", body: [
      "You can ask to see your data, correct it, delete it, get a copy of it, limit how it's used, or object to its use. Much of that is in the app; for the rest, write to us and we'll answer within a month.",
      "If you're not happy with the answer, you can complain to the CNIL, the French data protection authority, at cnil.fr.",
    ] },
    { title: "Age and changes", body: [
      "Coilà is for people aged 15 and over. If we learn that someone younger has an account, we delete it.",
      "If this page changes in a way that matters to you, we'll tell you in the app or by email.",
    ] },
  ],
  fr: [
    { title: "En bref", body: [
      "Coilà garde ce que tu lui dis pour te montrer tes sorties, et les montrer aux amis que tu choisis. Pas de pub, pas de traceurs, et tes données ne sont pas vendues.",
      `Coilà est géré par Tom Ungerer, un particulier à Marseille, responsable de tes données. Pour toute question, écris à ${CONTACT}.`,
    ] },
    { title: "Ce que Coilà garde", body: [
      [
        "Ton compte : adresse e-mail, mot de passe (brouillé, donc illisible pour tout le monde), nom, nom d'utilisateur, date de naissance, langue et ville.",
        "Si tu les ajoutes : une photo, ton genre.",
        "Tes sorties : les lieux où tu passes (ou le nom que tu donnes à un endroit qui n'est pas sur la carte), quand, avec qui, et les cafés que tu ajoutes, à emporter ou non. Coilà en déduit ton café habituel, pour toi seulement. Si tu choisis toi-même tes cafés habituels, personne d'autre ne les voit.",
        "Les lieux que tu aimes, que tu n'aimes pas ou que tu as essayés, et les endroits où un café t'a plu ou non.",
        "Tes amis, groupes, invitations, notifications, et la dernière fois que tu as dit santé à un ami.",
        "Les lieux et cafés que tu ajoutes, les modifications que tu proposes ou que tu fais, et si tu as le grain Coilà. Tes grains de café sont calculés à partir de ça et de tes sorties.",
        "Si tu acceptes les notifications : l'adresse que ton navigateur nous donne pour joindre ton téléphone.",
      ],
    ] },
    { title: "Ta position", body: [
      "Coilà n'utilise ta position que si tu l'acceptes, et seulement quand l'appli est ouverte. Elle sert à montrer ce qu'il y a près de toi.",
      "Si les alertes « un ami prend un café près de toi » sont activées, Coilà garde aussi le dernier endroit où l'appli était ouverte, arrondi à 100 mètres environ. Seul le plus récent est gardé, il est ignoré au bout de deux heures, il n'est jamais montré à personne, et désactiver les alertes l'efface.",
    ] },
    { title: "Qui voit quoi", body: [
      [
        "Toute personne qui a un compte : ton nom d'utilisateur, ton nom, ta photo, tes amis, ton grain Coilà et ton grain doré si tu les as, et les lieux que tu aimes ou n'aimes pas.",
        "Tes amis, et les personnes que tu ajoutes à une sortie : où tu étais (avec le nom que tu as donné, si ce n'est pas sur la carte), quand, avec qui et ce que tu as bu. Les amis à proximité peuvent être prévenus quand tu ajoutes un café.",
        "Toute personne qui a ton lien d'invitation personnel, même sans compte : ton prénom, ton pseudo et ta photo, pour savoir qui l'invite. L'aperçu du lien dans une discussion montre ton prénom. Tu peux changer de lien quand tu veux.",
        "Les admins de Coilà : les lieux et cafés que tu ajoutes ou corriges, avec ton nom d'utilisateur, pour pouvoir les vérifier.",
        "Toi seulement : les sorties privées, ton adresse e-mail, ta date de naissance et ton genre.",
      ],
      "Le mode ninja, dans les réglages, cache toutes tes sorties aux autres, même les anciennes, tant qu'il est activé. Si quelqu'un t'ajoute à sa sortie, seule cette personne voit que tu y étais. Les lieux que tu aimes, et les invitations que tu envoies, acceptes ou refuses, restent visibles. Si tu acceptes une invitation, la personne qui l'a envoyée est prévenue si tu changes d'avis, et quand tu arrives, sauf si ta sortie est privée ou le mode ninja activé.",
      "La page d'un lieu dit aussi à tout le monde combien de visites et de visiteurs il a eus : des chiffres, jamais des noms. Les sorties privées et les personnes en mode ninja ne sont pas comptées.",
      "Un ami, c'est quelqu'un que tu as accepté et qui t'a accepté. Envoyer ton lien d'invitation personnel, c'est accepter d'avance qui s'inscrit avec, et s'inscrire avec un lien, c'est accepter la personne qui l'a envoyé. La personne qui gère Coilà peut accéder à la base de données pour la faire fonctionner, régler les problèmes et répondre aux demandes.",
    ] },
    { title: "Pourquoi on en a le droit", body: [
      [
        "Pour te fournir le service demandé : ton compte, tes sorties, tes cafés et tes amis.",
        "Parce que tu as dit oui : ta position, les notifications et tes infos facultatives. Tu peux changer d'avis à tout moment en les désactivant ou en les supprimant.",
        "Parce qu'on a une raison légitime : garder Coilà sûr et en état de marche.",
      ],
      "Tu choisis ce que tu notes, et ça ne sert jamais à la publicité ni à prendre des décisions sur toi.",
    ] },
    { title: "Les services utilisés", body: [
      [
        "Convex stocke les données, en Irlande.",
        "Cloudflare diffuse le site.",
        "Resend envoie les e-mails du compte.",
        "Google, seulement si tu choisis Continuer avec Google : il confirme qui tu es et donne à Coilà ton nom et ton adresse e-mail.",
        "OpenStreetMap fournit les cartes, et trouve les adresses quand tu ajoutes un lieu.",
        "Adobe Fonts fournit une partie des lettres.",
        "Google, Apple ou Mozilla transmettent les notifications à ton téléphone, selon ton navigateur.",
      ],
      "Chacun ne reçoit que ce qu'il lui faut, comme ton adresse internet quand une carte ou une police se charge. Certains sont des entreprises américaines : des données peuvent donc être traitées hors de l'Union européenne, avec les garanties prévues par le droit européen.",
      "Les liens vers les cartes, les taxis, les transports et Instagram ouvrent ces services, qui ont leurs propres règles.",
    ] },
    { title: "Sur ton téléphone", body: [
      "Coilà te garde connecté et enregistre une copie de tes écrans sur ton téléphone, pour marcher sans réseau. Te déconnecter efface tes données personnelles. Coilà n'utilise aucun cookie publicitaire ou de suivi.",
      "Le café d'Aujourd'hui bouge quand tu penches ton téléphone. Ça reste sur ton téléphone : le mouvement n'est jamais enregistré ni envoyé.",
    ] },
    { title: "Combien de temps", body: [
      "Tes données sont gardées tant que tu as un compte. Tu peux supprimer une sortie ou un café quand tu veux.",
      "Réglages › Mon compte › Supprimer mon compte efface ton profil tout de suite, et tout ce que tu as noté peu après. Les lieux, cafés, corrections et tournées que tu as ajoutés restent, sans ton nom ; tes grains de café disparaissent. Le mot de passe brouillé reste aussi, sans lien avec un nom ou une adresse e-mail. Des copies peuvent rester un moment dans les sauvegardes et journaux des services utilisés.",
    ] },
    { title: "Tes droits", body: [
      "Tu peux demander à voir tes données, les corriger, les supprimer, en recevoir une copie, limiter leur utilisation ou t'y opposer. Une bonne partie se fait dans l'appli ; pour le reste, écris-nous et on te répond dans le mois.",
      "Si la réponse ne te convient pas, tu peux porter plainte auprès de la CNIL, sur cnil.fr.",
    ] },
    { title: "Âge et changements", body: [
      "Coilà est réservé aux personnes de 15 ans et plus. Si on apprend qu'une personne plus jeune a un compte, on le supprime.",
      "Si cette page change d'une façon qui compte pour toi, on te prévient dans l'appli ou par e-mail.",
    ] },
  ],
};

export const TERMS: Both = {
  en: [
    { title: "The deal", body: [
      "Coilà is a free app for remembering your coffees: where, who with and which ones. By making an account you agree to these terms.",
      `It's run by Tom Ungerer, an individual in Marseille, France. Contact: ${CONTACT}. The website is hosted by Cloudflare, Inc. and its data by Convex, Inc., both in San Francisco, USA.`,
    ] },
    { title: "15 and over", body: [
      "You must be at least 15. Give your real date of birth.",
    ] },
    { title: "A diary, not advice", body: [
      "Coilà counts coffees, not caffeine. Its totals aren't medical advice. If you're worried about how much coffee you drink, talk to a doctor or a pharmacist.",
    ] },
    { title: "Your account", body: [
      "One account per person, and keep your password to yourself. Tell us if you think someone else is using it.",
      "You can leave whenever you like: Settings › My account › Delete my account.",
    ] },
    { title: "Other people", body: [
      "Be decent. Don't harass anyone, pretend to be someone else, or say you were with people who weren't there.",
      "Don't try to break Coilà, copy its data in bulk, or see what isn't yours to see.",
    ] },
    { title: "What you add", body: [
      "Your photo and everything you log stay yours. You let Coilà store them and show them as the privacy policy says, for as long as you have an account.",
      "Places, coffees and corrections you add are for everyone. Coilà can keep, change or remove them, even after you leave. Only add what's true and what you have the right to share.",
      "You get a coffee bean for each café you go to, and a golden one once 5 people who joined with your invite are your friends: for that, Coilà keeps who invited whom. They're for fun: they have no money value. After 10 approved changes, Coilà can give you the Coilà bean: most of your corrections then show straight away, without waiting for an admin. Coilà decides who gets it and can take it back.",
      "If what you add is wrong or made up, Coilà can stop you adding and correcting places and coffees. The rest of the app keeps working.",
    ] },
    { title: "Cafés and coffees", body: [
      "Opening hours, menus and addresses come from people and can be wrong or out of date. Check with the café if it matters. Places come from OpenStreetMap contributors (ODbL), and some addresses from the French Base Adresse Nationale and business register (Licence Ouverte). Coilà isn't connected with the places and brands it lists.",
    ] },
    { title: "If something goes wrong", body: [
      "Coilà is made with care but comes as it is: it can break, change or stop. If it's going to close, we'll try to tell you first.",
      "We aren't responsible for what you decide to drink or do, or for mistakes in what people add. Nothing here removes rights or responsibilities that the law says can't be removed.",
      "We can suspend or close an account that breaks these terms. Unless it's urgent, we'll tell you why first.",
    ] },
    { title: "Changes and law", body: [
      "If these terms change in a way that matters, we'll tell you before it applies. If you don't agree, you can delete your account.",
      "French law applies, and you keep any protection the law of your own country gives you. If we disagree, write first: most things can be sorted out that way.",
    ] },
  ],
  fr: [
    { title: "Le principe", body: [
      "Coilà est une appli gratuite pour se souvenir de ses cafés : où, avec qui et quel café. En créant un compte, tu acceptes ces conditions.",
      `Elle est gérée par Tom Ungerer, un particulier à Marseille. Contact : ${CONTACT}. Le site est hébergé par Cloudflare, Inc. et ses données par Convex, Inc., toutes deux à San Francisco, États-Unis.`,
    ] },
    { title: "15 ans et plus", body: [
      "Tu dois avoir au moins 15 ans. Donne ta vraie date de naissance.",
    ] },
    { title: "Un carnet, pas un conseil", body: [
      "Coilà compte les cafés, pas la caféine. Ses totaux ne sont pas des conseils médicaux. Si ta consommation de café t'inquiète, parles-en à ton médecin ou en pharmacie.",
    ] },
    { title: "Ton compte", body: [
      "Un compte par personne, et garde ton mot de passe pour toi. Préviens-nous si tu penses que quelqu'un d'autre l'utilise.",
      "Tu peux partir quand tu veux : Réglages › Mon compte › Supprimer mon compte.",
    ] },
    { title: "Les autres", body: [
      "Reste correct. Ne harcèle personne, ne te fais pas passer pour quelqu'un d'autre, et ne dis pas que des gens étaient là s'ils n'y étaient pas.",
      "N'essaie pas de casser Coilà, d'en copier les données en masse ou de voir ce qui ne te regarde pas.",
    ] },
    { title: "Ce que tu ajoutes", body: [
      "Ta photo et tout ce que tu ajoutes restent à toi. Tu permets à Coilà de les garder et de les montrer comme le dit la politique de confidentialité, tant que tu as un compte.",
      "Les lieux, cafés et corrections que tu ajoutes sont pour tout le monde. Coilà peut les garder, les modifier ou les retirer, même après ton départ. N'ajoute que ce qui est vrai et que tu as le droit de partager.",
      "Tu as un grain de café pour chaque café où tu vas, et un doré quand 5 personnes inscrites grâce à ton invitation font partie de tes amis : pour ça, Coilà garde qui a invité qui. C'est pour s'amuser : ils n'ont aucune valeur en argent. Après 10 modifications approuvées, Coilà peut te donner le grain Coilà : la plupart de tes corrections s'affichent alors tout de suite, sans attendre un admin. Coilà décide qui le reçoit et peut le reprendre.",
      "Si ce que tu ajoutes est faux ou inventé, Coilà peut t'empêcher d'ajouter et de corriger des lieux et des cafés. Le reste de l'appli continue de marcher.",
    ] },
    { title: "Les lieux et les cafés", body: [
      "Horaires, cartes et adresses viennent des gens et peuvent être faux ou dépassés. Vérifie auprès du café si c'est important. Les lieux viennent des contributeurs d'OpenStreetMap (ODbL), et certaines adresses de la Base Adresse Nationale et du registre des entreprises (Licence Ouverte). Coilà n'a pas de lien avec les lieux et marques affichés.",
    ] },
    { title: "En cas de problème", body: [
      "Coilà est fait avec soin mais fourni tel quel : il peut tomber en panne, changer ou s'arrêter. S'il doit fermer, on essaiera de te prévenir avant.",
      "On n'est pas responsables de ce que tu décides de boire ou de faire, ni des erreurs dans ce que les gens ajoutent. Rien ici n'enlève les droits et responsabilités que la loi interdit d'enlever.",
      "On peut suspendre ou fermer un compte qui ne respecte pas ces conditions. Sauf urgence, on te dira d'abord pourquoi.",
    ] },
    { title: "Changements et loi", body: [
      "Si ces conditions changent d'une façon qui compte, on te prévient avant. Si tu n'es pas d'accord, tu peux supprimer ton compte.",
      "Le droit français s'applique, et tu gardes les protections de la loi de ton pays. En cas de désaccord, écris-nous d'abord : la plupart des choses se règlent comme ça.",
    ] },
  ],
};
