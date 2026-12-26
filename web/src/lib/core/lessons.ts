/** Contenu de « Comprendre » : tout est fictif, sauf les mécanismes. */
import { L } from '#lib/i18n.svelte.ts';
import { parseMessage } from './headers';
import { SAMPLES } from './samples';

export interface Step {
	title: string;
	/** Où regarder. */
	where: string;
	why: string;
	good: { code: string; note: string };
	bad: { code: string; note: string };
	/** Quand la même chose est normale. */
	fair: string;
}
/** Six contrôles, dans l'ordre où ils font gagner le plus de temps. `**` entoure le passage à voir. */
export const steps = (): Step[] => [
	{
		title: L('Who claims to be writing?', 'Qui prétend écrire ?'),
		where: 'From',
		why: L(
			'Skip the name, read the address, and in the address only what follows “@”. The name is free text. In a domain, the end is what counts: the two words around the last dot.',
			"Ignorer le nom, lire l'adresse, et dans l'adresse seulement ce qui suit « @ ». Le nom est un texte libre. Dans un domaine, c'est la fin qui compte : les deux mots autour du dernier point."
		),
		good: {
			code: 'From: Claire Morel <claire.morel@**north-studio.example**>',
			note: L('The usual address, letter for letter.', "L'adresse habituelle, lettre pour lettre.")
		},
		bad: {
			code: 'From: "North Studio" <contact@north-studio.example.**secure-mail.example**>',
			note: L(
				'The real domain is secure-mail.example. What comes before it was chosen by its owner.',
				'Le vrai domaine est secure-mail.example. Ce qui précède a été choisi par son propriétaire.'
			)
		},
		fair: L(
			'Some services send from a domain of their own, such as a booking or invoicing tool. Look for that domain on the company’s site, not in the message.',
			"Certains services envoient depuis leur propre domaine, comme un outil de réservation ou de facturation. Cherchez ce domaine sur le site de l'entreprise, pas dans le message."
		)
	},
	{
		title: L('Was this name verified?', 'Ce nom a-t-il été vérifié ?'),
		where: 'Authentication-Results',
		why: L(
			'Look for dmarc=. It is the only result about the address you see. SPF and DKIM can both pass for another domain. Only the topmost field, written by your own server, counts.',
			"Chercher dmarc=. C'est le seul résultat qui parle de l'adresse que vous voyez. SPF et DKIM peuvent réussir tous les deux pour un autre domaine. Seul compte le champ le plus haut, écrit par votre serveur."
		),
		good: {
			code: 'dkim=pass header.d=north-studio.example;\n**dmarc=pass** header.from=north-studio.example',
			note: L(
				'The signature carries the same domain as From.',
				'La signature porte le même domaine que le From.'
			)
		},
		bad: {
			code: 'spf=pass smtp.mailfrom=bounce@quick-invoices.example;\n**dmarc=fail** header.from=supplier-alpha.example',
			note: L(
				'SPF passes, but for quick-invoices. Nothing links it to the supplier displayed.',
				'SPF réussit, mais pour quick-invoices. Rien ne le relie au fournisseur affiché.'
			)
		},
		fair: L(
			'A forwarded message, a mailing list or a badly configured tool also fails. The result then says “not proven”, not “fake”.',
			'Un transfert, une liste de diffusion ou un outil mal réglé échoue aussi. Le résultat dit alors « non prouvé », pas « faux ».'
		)
	},
	{
		title: L('Where would a reply go?', 'Où partirait une réponse ?'),
		where: 'Reply-To',
		why: L(
			'Often absent, and that is normal. When it exists, it silently replaces the sender in your reply.',
			"Souvent absent, et c'est normal. S'il existe, il remplace l'expéditeur dans votre réponse, sans prévenir."
		),
		good: {
			code: 'From: Shop <news@shop.example>\nReply-To: support@**shop.example**',
			note: L('Same company.', 'Même entreprise.')
		},
		bad: {
			code: 'From: Accounts <billing@supplier-alpha.example>\nReply-To: **payments.supplier.alpha@gmail.com**',
			note: L(
				'A company that has its reply sent to a free mailbox: the classic of payment fraud.',
				'Une entreprise qui fait répondre sur une boîte gratuite : le classique de la fraude au virement.'
			)
		},
		fair: L(
			'A different Reply-To is common: newsletters, support tickets, automatic replies, web forms, a freelancer using Gmail. It matters when money, a password or urgency comes with it.',
			"Un Reply-To différent est courant : lettres d'information, tickets de support, réponses automatiques, formulaires web, indépendant sur Gmail. Il compte quand s'y ajoutent de l'argent, un mot de passe ou de l'urgence."
		)
	},
	{
		title: L('Where does it come from?', "D'où vient-il ?"),
		where: 'Received',
		why: L(
			'Read from bottom to top. Find the line where your server (“by”) receives from an outside machine (“from”). In brackets is what your server observed; the name just after “from” is only what the machine claims. Everything below that line may be made up.',
			"Lire de bas en haut. Chercher la ligne où votre serveur (« by ») reçoit d'une machine extérieure (« from »). Entre parenthèses, ce que votre serveur a constaté ; le nom juste après « from » n'est que ce que la machine prétend. Tout ce qui est en dessous peut être inventé."
		),
		good: {
			code: 'Received: from smtp.north-studio.example (**smtp.north-studio.example** [192.0.2.25])\n  by mx-in-01.enterprise.example',
			note: L(
				'The claimed name and the observed one agree.',
				'Le nom annoncé et le nom constaté concordent.'
			)
		},
		bad: {
			code: 'Received: from mail.bank.example (**unknown** [203.0.113.45])\n  by mx-in-02.enterprise.example',
			note: L(
				'The machine says “bank”, your server found no name for this address.',
				"La machine dit « banque », votre serveur n'a trouvé aucun nom pour cette adresse."
			)
		},
		fair: L(
			'Many small, honest servers have no name or a wrong one. Alone, this proves nothing.',
			"Beaucoup de petits serveurs honnêtes n'ont pas de nom, ou un mauvais. Seul, cela ne prouve rien."
		)
	},
	{
		title: L('Do the times hold together?', 'Les heures se tiennent-elles ?'),
		where: 'Date, Received',
		why: L(
			'Convert everything to the same time zone. A few seconds between servers is normal. An hour that goes backwards or a time zone that does not match the sender deserves a question.',
			"Ramener tout au même fuseau. Quelques secondes entre deux serveurs, c'est normal. Une heure qui recule ou un fuseau qui ne colle pas à l'expéditeur mérite une question."
		),
		good: {
			code: 'Date: Tue, 15 Dec 2026 09:12:03 **+0100**\nReceived: … 09:12:07 +0100',
			note: L('Four seconds, same time zone.', 'Quatre secondes, même fuseau.')
		},
		bad: {
			code: 'Date: **Mon**, 16 Dec 2026 10:48:25 **+0400**',
			note: L(
				'That day was a Wednesday: a mail client does not make that mistake, a script does.',
				'Ce jour-là était un mercredi : une messagerie ne fait pas cette erreur, un script oui.'
			)
		},
		fair: L(
			'A traveller, a computer set to the wrong time or an old business program gives the same result.',
			'Un voyageur, un ordinateur mal réglé ou un vieux logiciel métier donnent le même résultat.'
		)
	},
	{
		title: L('What does it want from me?', 'Que veut-on de moi ?'),
		where: L('The text, links and files', 'Le texte, les liens, les fichiers'),
		why: L(
			'Headers say who sent the message, never whether they are honest. Money, a password, a code, urgency or secrecy: that is when you confirm by phone, with a number you already had.',
			"Les en-têtes disent qui a envoyé, jamais s'il est honnête. Argent, mot de passe, code, urgence ou secret : c'est là qu'on confirme par téléphone, avec un numéro qu'on avait déjà."
		),
		good: {
			code: 'https://**north-studio.example**/minutes/monday',
			note: L('The link leads to the site of the sender.', "Le lien mène au site de l'expéditeur.")
		},
		bad: {
			code: 'https://www.bank.example-secure@**kit-42.run.example**/login',
			note: L(
				'In a web address, everything before “@” is ignored. The site is kit-42.run.example.',
				'Dans une adresse web, tout ce qui précède « @ » est ignoré. Le site est kit-42.run.example.'
			)
		},
		fair: L(
			'Real companies also use tracking links and outside platforms. If in doubt, open their site yourself.',
			'De vraies entreprises utilisent aussi des liens de suivi et des plateformes externes. En cas de doute, ouvrez leur site vous-même.'
		)
	}
];

export interface Sign {
	sign: string;
	example: string;
	means: string;
	/** Quand ce signe est normal. */
	fair: string;
	/** 3 : confirmer avant d'agir ; 2 : à recouper ; 1 : ne vaut que cumulé. Aucun ne prouve seul. */
	weight: 1 | 2 | 3;
}
export const signs = (): Sign[] => [
	{
		sign: L('DMARC failed', 'DMARC en échec'),
		example: 'dmarc=fail (p=reject)',
		means: L(
			'Nothing proves the domain displayed. With p=reject, its owner asked for such messages to be refused.',
			'Rien ne prouve le domaine affiché. Avec p=reject, son propriétaire demandait de refuser ce genre de message.'
		),
		fair: L(
			'A forwarded message, a mailing list, or a company that forgot to declare a tool.',
			'Transfert, liste de diffusion, ou entreprise qui a oublié de déclarer un outil.'
		),
		weight: 3
	},
	{
		sign: L('Lookalike domain', 'Domaine sosie'),
		example: 'north-stud1o.example · rnicrosoft.example · xn--…',
		means: L(
			'Bought to be misread: it passes SPF, DKIM and DMARC, because it is a real domain. Only your eyes stop it.',
			"Acheté pour être mal lu : il réussit SPF, DKIM et DMARC, car c'est un vrai domaine. Seul votre œil l'arrête."
		),
		fair: L(
			'Two real companies can have similar names. Compare with an address you already know.',
			'Deux vraies entreprises peuvent avoir des noms proches. Comparez avec une adresse déjà connue.'
		),
		weight: 3
	},
	{
		sign: L('Another address in the name', 'Une autre adresse dans le nom'),
		example: '"boss@company.example" <x81@mailer.example>',
		means: L(
			'Made for phones, which only show the name.',
			"Fait pour les téléphones, qui n'affichent que le nom."
		),
		fair: L(
			'Some mailing lists and ticketing tools put the author’s address in the name.',
			"Certaines listes et certains outils de tickets mettent l'adresse de l'auteur dans le nom."
		),
		weight: 3
	},
	{
		sign: L('Impossible domain', 'Domaine impossible'),
		example: 'contact@postoffice · info@𝗯𝗮𝗻𝗸.example',
		means: L(
			'No dot, or letters that are not real ones: it cannot receive a reply.',
			'Pas de point, ou des lettres qui n’en sont pas : il ne peut pas recevoir de réponse.'
		),
		fair: L(
			'A printer, a scanner or an internal server that writes a local name.',
			'Une imprimante, un scanner ou un serveur interne qui écrit un nom local.'
		),
		weight: 3
	},
	{
		sign: L('Reply diverted', 'Réponse détournée'),
		example: 'Reply-To: director.name@gmail.com',
		means: L(
			'The conversation will continue with someone else.',
			'La conversation se poursuivra avec quelqu’un d’autre.'
		),
		fair: L(
			'Newsletter, support, automatic reply, web form, assistant answering for someone.',
			"Lettre d'information, support, réponse automatique, formulaire web, assistant qui répond pour quelqu'un."
		),
		weight: 3
	},
	{
		sign: L('Fake authentication result', "Faux résultat d'authentification"),
		example: 'Authentication-Results: mx.your-company.example; dmarc=pass',
		means: L(
			'Written below the entry line: the sender slipped it in to reassure you.',
			"Écrit sous la ligne d'entrée : l'expéditeur l'a glissé pour rassurer."
		),
		fair: L(
			'A message that already went through your company once keeps the older result.',
			"Un message déjà passé une fois par votre entreprise garde l'ancien résultat."
		),
		weight: 3
	},
	{
		sign: L('Conversation that never existed', "Conversation qui n'a jamais existé"),
		example: L('“Re:” without In-Reply-To or References', '« Re: » sans In-Reply-To ni References'),
		means: L(
			'A real reply names the message it answers.',
			'Une vraie réponse cite le message auquel elle répond.'
		),
		fair: L(
			'Some phones and business programs drop these fields, and some people type “Re:” by hand.',
			'Certains téléphones et logiciels métier perdent ces champs, et certains tapent « Re: » à la main.'
		),
		weight: 2
	},
	{
		sign: L('Link to a public hosting service', 'Lien vers un hébergement public'),
		example: 'storage.googleapis.com/x/login.html',
		means: L(
			'The famous name belongs to the host. Anyone can publish a page there.',
			"Le nom célèbre est celui de l'hébergeur. N'importe qui peut y publier une page."
		),
		fair: L(
			'Many companies store their images and documents there.',
			"Beaucoup d'entreprises y rangent leurs images et leurs documents."
		),
		weight: 2
	},
	{
		sign: L('Risky attachment', 'Pièce jointe à risque'),
		example: 'invoice.pdf.html · scan.iso · order.lnk',
		means: L(
			'The last extension is the real one. HTML shows a fake login page, ISO and LNK start a program.',
			'La dernière extension est la vraie. Le HTML affiche une fausse page de connexion, ISO et LNK lancent un programme.'
		),
		fair: L(
			'Banks and payroll services sometimes send encrypted HTML files. Ask before opening.',
			"Des banques ou services de paie envoient parfois des fichiers HTML chiffrés. Demandez avant d'ouvrir."
		),
		weight: 2
	},
	{
		sign: L('SPF failed', 'SPF en échec'),
		example: 'spf=fail · spf=softfail',
		means: L(
			'The server is not on the list. Also happens with every forwarded message.',
			"Le serveur n'est pas sur la liste. Arrive aussi à tout message transféré."
		),
		fair: L(
			'Any forwarding is enough to cause it.',
			"N'importe quel transfert suffit à le provoquer."
		),
		weight: 1
	},
	{
		sign: L('Different Return-Path', 'Return-Path différent'),
		example: 'Return-Path: <bounce@mailer.example>',
		means: L(
			'Normal for newsletters and online services. Only counts together with a DMARC failure.',
			"Normal pour les lettres d'information et les services en ligne. Ne compte qu'avec un échec DMARC."
		),
		fair: L(
			'Almost every newsletter and online service.',
			"Presque toutes les lettres d'information et services en ligne."
		),
		weight: 1
	},
	{
		sign: L('Sending script', "Script d'envoi"),
		example: 'X-PHP-Originating-Script · X-Mailer: PHPMailer',
		means: L(
			'Sent by a website. Common for an order form, strange for a colleague.',
			'Envoyé par un site web. Courant pour un formulaire, étrange pour un collègue.'
		),
		fair: L(
			'Order confirmations, contact forms, booking sites.',
			'Confirmations de commande, formulaires de contact, sites de réservation.'
		),
		weight: 1
	}
];

/** [ce qu'on croit, ce qu'il en est] */
export const falseAlarms = (): [string, string][] => [
	[
		L('“spf=fail, so it is fake.”', '« spf=fail, donc c’est faux. »'),
		L(
			'A forwarded message or a mailing list breaks SPF. If DKIM passes for the From domain, DMARC passes too: the sender is confirmed.',
			"Un transfert ou une liste de diffusion casse SPF. Si DKIM réussit pour le domaine du From, DMARC réussit aussi : l'expéditeur est confirmé."
		)
	],
	[
		L(
			'“The sending server has nothing to do with the company.”',
			"« Le serveur d'envoi n'a rien à voir avec l'entreprise. »"
		),
		L(
			'Many companies send through a provider. What matters is the domain that signs, not the name of the machine.',
			"Beaucoup d'entreprises passent par un prestataire. Ce qui compte est le domaine qui signe, pas le nom de la machine."
		)
	],
	[
		L('“The address in Return-Path is unreadable.”', '« L’adresse du Return-Path est illisible. »'),
		L(
			'Services put a tracking code there to know which address bounced.',
			'Les services y mettent un code de suivi, pour savoir quelle adresse est en erreur.'
		)
	]
];
export const falseComfort = (): [string, string][] => [
	[
		L('“Everything is pass, so it is safe.”', '« Tout est à pass, donc c’est sûr. »'),
		L(
			'It only means the domain is genuine. The fraudster may own that domain, or have stolen a real mailbox.',
			'Cela dit seulement que le domaine est authentique. Le fraudeur peut posséder ce domaine, ou avoir volé une vraie boîte.'
		)
	],
	[
		L('“It comes from Google or Microsoft.”', '« Ça vient de Google ou de Microsoft. »'),
		L(
			'Their servers also carry the mail of anyone who opens an account.',
			'Leurs serveurs transportent aussi le courrier de quiconque ouvre un compte.'
		)
	],
	[
		L('“It is signed with PGP.”', '« C’est signé en PGP. »'),
		L(
			'A signature block is only text until it has been checked with a key you already trust.',
			"Un bloc de signature n'est qu'un texte tant qu'il n'est pas vérifié avec une clé déjà connue."
		)
	]
];

/** [arnaque, ce que montrent les en-têtes, ce qui tranche] */
export const scams = (): [string, string, string][] => [
	[
		L('Fake supplier, new bank details', 'Faux fournisseur, nouveau RIB'),
		L(
			'DMARC failed, or a domain one letter away. Replies often diverted.',
			'DMARC en échec, ou domaine à une lettre près. Réponses souvent détournées.'
		),
		L(
			'Call the supplier on the number from an old invoice.',
			"Appeler le fournisseur au numéro d'une ancienne facture."
		)
	],
	[
		L('Urgent request from the boss', 'Demande urgente du patron'),
		L(
			'The right name, a free mailbox. SPF, DKIM and DMARC all pass: they confirm Gmail, not your boss.',
			'Le bon nom, une boîte gratuite. SPF, DKIM et DMARC réussissent : ils confirment Gmail, pas votre patron.'
		),
		L('Read the address, then ask in person.', 'Lire l’adresse, puis demander de vive voix.')
	],
	[
		L('Parcel, fine, tax refund', 'Colis, amende, remboursement'),
		L(
			'A domain unrelated to the brand, a link to a public host, a mass-mailing tool.',
			'Un domaine sans rapport avec la marque, un lien vers un hébergement public, un outil d’envoi en masse.'
		),
		L(
			'Go to the site yourself, never through the link.',
			'Aller soi-même sur le site, jamais par le lien.'
		)
	],
	[
		L('Colleague whose mailbox was stolen', 'Collègue à la boîte piratée'),
		L(
			'Headers entirely normal: the message really comes from their account. Only an unusual IP address or time may show.',
			'En-têtes tout à fait normaux : le message vient vraiment de son compte. Seule une adresse IP ou une heure inhabituelle peut trahir.'
		),
		L(
			'The request is the only clue: confirm by phone.',
			'La demande est le seul indice : confirmer par téléphone.'
		)
	],
	[
		L('“I hacked your computer”', '« J’ai piraté votre ordinateur »'),
		L(
			'From identical to your own address, DMARC failed. It was simply written in.',
			'From identique à votre adresse, DMARC en échec. Elle a simplement été écrite là.'
		),
		L('Nothing was hacked: delete.', "Rien n'a été piraté : supprimer.")
	]
];

export interface Exercise {
	/** Exemple d'où viennent les champs montrés, à ouvrir pour vérifier. */
	sample: string;
	intro: string;
	fields: string[];
	/** Rang de la bonne réponse parmi `choices`. */
	answer: number;
	why: string;
}
export const choices = () => [
	L('Fake', 'Faux'),
	L('Legitimate', 'Légitime'),
	L('Genuine domain, but a trap', 'Vrai domaine, mais un piège')
];
export const exercises = (): Exercise[] => [
	{
		sample: 'spoof',
		intro: L('A supplier announces new bank details.', 'Un fournisseur annonce un nouveau RIB.'),
		fields: ['authentication-results', 'from', 'reply-to'],
		answer: 0,
		why: L(
			'dmarc=fail. The spf=pass only confirms quick-invoices.example, and the reply would go to a free mailbox.',
			'dmarc=fail. Le spf=pass ne confirme que quick-invoices.example, et la réponse partirait vers une boîte gratuite.'
		)
	},
	{
		sample: 'liste',
		intro: L(
			'A message received through a mailing list.',
			'Un message reçu par une liste de diffusion.'
		),
		fields: ['authentication-results', 'arc-authentication-results', 'from', 'list-id'],
		answer: 1,
		why: L(
			'dmarc=fail, but there is a reason: the list changed the text, which broke the signature. The ARC field shows that the list received it with everything passing. It is worth what the list is worth: here, one you know.',
			"dmarc=fail, mais il y a une raison : la liste a modifié le texte, ce qui a cassé la signature. Le champ ARC montre qu'elle l'avait reçu avec tout à pass. Il vaut ce que vaut la liste : ici, une liste que vous connaissez."
		)
	},
	{
		sample: 'lookalike',
		intro: L(
			'You work at enterprise.example. The boss wants a confidential transfer.',
			'Vous travaillez chez enterprise.example. Le patron veut un virement confidentiel.'
		),
		fields: ['authentication-results', 'from', 'to'],
		answer: 2,
		why: L(
			'Everything passes, for enterprlse.example with an “l”. The company is enterprise.example with an “i”.',
			"Tout réussit, pour enterprlse.example avec un « l ». L'entreprise est enterprise.example avec un « i »."
		)
	},
	{
		sample: 'newsletter',
		intro: L(
			'News from a bookshop you know.',
			"Des nouvelles d'une librairie que vous connaissez."
		),
		fields: ['return-path', 'authentication-results', 'from'],
		answer: 1,
		why: L(
			'The Return-Path belongs to a sending platform, which is usual. One DKIM signature is that of harbour-books.example, so DMARC passes.',
			"Le Return-Path est celui d'une plateforme d'envoi, c'est courant. Une des signatures DKIM est celle de harbour-books.example : DMARC réussit."
		)
	},
	{
		sample: 'forge',
		intro: L('PayPal says your account is limited.', 'PayPal annonce que votre compte est limité.'),
		fields: ['authentication-results', 'received', 'from'],
		answer: 0,
		why: L(
			'Your server wrote the first result: nothing passes. The second one, full of “pass”, sits below the line where the unknown machine 203.0.113.99 comes in: the sender wrote it. And the domain is paypa1, with a “1”.',
			"Votre serveur a écrit le premier résultat : rien ne réussit. Le second, plein de « pass », est sous la ligne où entre la machine inconnue 203.0.113.99 : c'est l'expéditeur qui l'a écrit. Et le domaine est paypa1, avec un « 1 »."
		)
	}
];
/** Champs de l'exemple, tels quels et dans leur ordre. */
export const excerpt = (e: Exercise): string =>
	parseMessage(SAMPLES.find((s) => s.id === e.sample)!.raw)
		.headers.filter((h) => e.fields.includes(h.key))
		.map((h) => h.raw.replace(/\r\n\t/g, '\n  '))
		.join('\n');
