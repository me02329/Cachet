/** Lexique : chaque champ reçoit une explication, au besoin par famille de préfixe. */
import { i18n, L, type Locale } from '#lib/i18n.svelte.ts';

export type Author = 'Sender' | 'Relay' | 'Recipient' | 'Varies';
export const GROUPS = [
	'Identity',
	'Message',
	'Route',
	'Authentication',
	'Filtering',
	'Lists and bulk mail',
	'Format',
	'Microsoft',
	'Google',
	'Concepts'
] as const;
export type Group = (typeof GROUPS)[number];
export const groupLabel = (g: Group): string =>
	({
		Identity: L('Identity', 'Identité'),
		Message: 'Message',
		Route: L('Route', 'Trajet'),
		Authentication: L('Authentication', 'Authentification'),
		Filtering: L('Filtering', 'Filtrage'),
		'Lists and bulk mail': L('Lists and bulk mail', 'Listes et envois'),
		Format: 'Format',
		Microsoft: 'Microsoft',
		Google: 'Google',
		Concepts: L('Concepts', 'Notions')
	})[g];
export const authorLabel = (a: Author): string =>
	({
		Sender: L('sender', 'expéditeur'),
		Relay: L('relay', 'relais'),
		Recipient: L('recipient', 'destinataire'),
		Varies: L('varies', 'variable')
	})[a];

export interface Entry {
	id: string;
	/** Noms de champs couverts, en minuscules ; « * » final = préfixe. */
	match: string[];
	title: string;
	group: Group;
	by?: Author;
	text: string;
	/** Ce qu'on y cherche pendant une analyse. */
	check?: string;
	ref?: string;
}

const f = (
	title: string,
	group: Group,
	by: Author,
	text: string,
	check = '',
	ref = '',
	...more: string[]
): Entry => ({
	id: title
		.toLowerCase()
		.replace(/\*/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, ''),
	match: [title.toLowerCase(), ...more],
	title,
	group,
	by,
	text,
	check,
	ref
});
const n = (id: string, title: string, text: string, check = '', ref = ''): Entry => ({
	id,
	match: [],
	title,
	group: 'Concepts',
	text,
	check,
	ref
});

const build = (): Entry[] => [
	// Identité
	f(
		'From',
		'Identity',
		'Sender',
		L(
			'Author shown to the reader: a free-form name and an address. The sender writes whatever they like; only DMARC ties this field to an authentication.',
			"Auteur affiché au lecteur : un nom libre et une adresse. L'expéditeur écrit ce qu'il veut ; seul DMARC relie ce champ à une authentification."
		),
		L(
			'Compare the name with the real address, and read the domain letter by letter.',
			'Comparer le nom et l’adresse réelle, lire le domaine lettre par lettre.'
		),
		'RFC 5322'
	),
	f(
		'Sender',
		'Identity',
		'Sender',
		L(
			'Account that actually sent the message when it differs from the author: assistant, sending platform.',
			"Compte qui a réellement émis le message quand il diffère de l'auteur : assistant, plateforme d'envoi."
		),
		L(
			'A Sender unrelated to From deserves an explanation.',
			'Un Sender sans lien avec le From mérite une explication.'
		),
		'RFC 5322'
	),
	f(
		'Reply-To',
		'Identity',
		'Sender',
		L(
			'Address used when clicking “Reply”. If absent, the reply goes to From.',
			'Adresse utilisée quand on clique sur « Répondre ». Absent, la réponse part vers le From.'
		),
		L(
			'A reply diverted to a free webmail address is the basic mechanism of payment fraud.',
			'Une réponse détournée vers une messagerie gratuite est le mécanisme de base des fraudes au virement.'
		),
		'RFC 5322'
	),
	f(
		'Return-Path',
		'Identity',
		'Recipient',
		L(
			'SMTP envelope sender (MAIL FROM), copied by the last server. It receives non-delivery reports. This is the domain SPF checks.',
			"Expéditeur de l'enveloppe SMTP (MAIL FROM), recopié par le dernier serveur. Il reçoit les avis de non-remise. C'est son domaine que SPF vérifie."
		),
		L(
			'A domain different from From is common with sending platforms; there should then be an aligned DKIM.',
			'Un domaine différent du From est courant avec les plateformes d’envoi ; il doit alors y avoir un DKIM aligné.'
		),
		'RFC 5321'
	),
	f(
		'To',
		'Identity',
		'Sender',
		L(
			'Displayed recipients. The real recipient is in the envelope and may be different.',
			"Destinataires affichés. Le vrai destinataire figure dans l'enveloppe et peut être différent."
		),
		L(
			'Check that your address is listed; otherwise the message reached you in blind copy.',
			'Vérifier que votre adresse y figure ; sinon, le message vous est parvenu en copie cachée.'
		),
		'RFC 5322'
	),
	f(
		'Cc',
		'Identity',
		'Sender',
		L('Recipients in copy, visible to everyone.', 'Destinataires en copie, visibles de tous.'),
		L(
			'Copies to made-up addresses simulate a real exchange.',
			'Des copies vers des adresses inventées simulent un échange réel.'
		),
		'RFC 5322'
	),
	f(
		'Bcc',
		'Identity',
		'Sender',
		L(
			'Blind copy. The field is normally removed before sending.',
			"Copie cachée. Le champ est normalement retiré avant l'envoi."
		),
		L(
			'Its presence points to a sent item or a faulty tool.',
			'Sa présence indique un élément envoyé ou un outil défectueux.'
		),
		'RFC 5322'
	),
	f(
		'Delivered-To',
		'Identity',
		'Recipient',
		L(
			'Mailbox where the message was finally delivered.',
			'Boîte où le message a finalement été déposé.'
		),
		L('Reveals the alias or forwarding used.', "Révèle l'alias ou le transfert utilisé."),
		'',
		'x-delivered-to',
		'x-original-to',
		'envelope-to',
		'x-envelope-to',
		'original-recipient'
	),
	f(
		'X-Envelope-From',
		'Identity',
		'Recipient',
		L(
			'Copy of the envelope sender, like Return-Path.',
			"Copie de l'expéditeur d'enveloppe, comme Return-Path."
		),
		L('Should match Return-Path.', 'Doit concorder avec Return-Path.'),
		'',
		'envelope-from',
		'x-env-sender'
	),
	f(
		'Resent-*',
		'Identity',
		'Relay',
		L(
			'Trace of a manual resend: who resent the message, when and to whom.',
			"Trace d'une réexpédition manuelle : qui a renvoyé le message, quand et à qui."
		),
		L(
			'Rare today; check that the dates are consistent.',
			'Rare aujourd’hui ; vérifier la cohérence des dates.'
		),
		'RFC 5322'
	),
	f(
		'Organization',
		'Identity',
		'Sender',
		L('Name of the organisation, typed freely.', 'Nom de l’organisation, saisi librement.'),
		L('No value as evidence.', 'Aucune valeur de preuve.'),
		'',
		'organisation',
		'x-organization'
	),
	// Message
	f(
		'Subject',
		'Message',
		'Sender',
		L(
			'Subject of the message, free text, often encoded as soon as it contains accents.',
			'Objet du message, texte libre, souvent encodé dès qu’il contient des accents.'
		),
		L(
			'Urgency, a fake “Re:”, invisible characters or letters from another alphabet.',
			'Urgence, faux « Re: », caractères invisibles ou lettres d’un autre alphabet.'
		),
		'RFC 5322'
	),
	f(
		'Date',
		'Message',
		'Sender',
		L(
			"Time of writing according to the sender's clock, time zone included.",
			"Date d'écriture selon l'horloge de l'expéditeur, fuseau compris."
		),
		L(
			'Compare with the first Received. An unexpected time zone hints at the origin.',
			'Comparer au premier Received. Un fuseau inattendu donne un indice sur l’origine.'
		),
		'RFC 5322'
	),
	f(
		'Message-ID',
		'Message',
		'Sender',
		L(
			'Unique identifier, of the form <random@domain>. Created by the mail client or the first server.',
			'Identifiant unique, de la forme <hasard@domaine>. Créé par le logiciel ou le premier serveur.'
		),
		L(
			'The domain often gives away the real system. This is the key to search for in logs.',
			'Le domaine trahit souvent le système réel. C’est la clé à chercher dans les journaux.'
		),
		'RFC 5322'
	),
	f(
		'In-Reply-To',
		'Message',
		'Sender',
		L(
			'Message-ID of the message this one replies to.',
			'Message-ID du message auquel celui-ci répond.'
		),
		L(
			'Missing on a “Re:”: the conversation may be fake.',
			'Absent sur un « Re: » : la conversation est peut-être simulée.'
		),
		'RFC 5322'
	),
	f(
		'References',
		'Message',
		'Sender',
		L('All the Message-IDs of the thread.', 'Tous les Message-ID du fil de discussion.'),
		L(
			'Compare with the messages actually exchanged.',
			'Comparer avec les messages réellement échangés.'
		),
		'RFC 5322'
	),
	f(
		'Thread-Topic',
		'Message',
		'Sender',
		L(
			'Thread subject, added by Outlook and Exchange.',
			'Sujet du fil, ajouté par Outlook et Exchange.'
		),
		L(
			'If it differs from the subject, the message was reused from an old thread.',
			'S’il diffère de l’objet, le message a été repris d’un ancien fil.'
		),
		'',
		'thread-index'
	),
	f(
		'Importance',
		'Message',
		'Sender',
		L(
			'Displayed priority. Three historical variants of the same setting.',
			"Priorité affichée. Trois variantes historiques d'un même réglage."
		),
		L(
			'A high priority is sometimes used to rush the reader.',
			'Une priorité haute sert parfois à presser le lecteur.'
		),
		'RFC 2156',
		'x-priority',
		'priority',
		'x-msmail-priority'
	),
	f(
		'X-Mailer',
		'Message',
		'Sender',
		L('Declared sending software.', "Logiciel d'envoi déclaré."),
		L(
			'A scripting library is abnormal for a message that claims to be personal.',
			'Une bibliothèque de script pour un message censé être personnel est anormale.'
		),
		'',
		'user-agent',
		'x-mimeole'
	),
	f(
		'X-Originating-IP',
		'Message',
		'Relay',
		L(
			"Address of the author's computer, recorded by some webmails.",
			"Adresse du poste de l'auteur, notée par certains webmails."
		),
		L(
			'Very useful to locate a compromised account, but can be forged outside your own infrastructure.',
			'Très utile pour situer un compte compromis, mais falsifiable hors de votre infrastructure.'
		),
		'',
		'x-sender-ip',
		'x-source-ip',
		'x-client-ip'
	),
	f(
		'X-PHP-Originating-Script',
		'Message',
		'Relay',
		L(
			'PHP script that sent the message, recorded by the hosting provider.',
			'Script PHP qui a envoyé le message, noté par l’hébergeur.'
		),
		L(
			'Points to the file to examine on a compromised website.',
			'Indique le fichier à examiner sur un site compromis.'
		),
		'',
		'x-php-script',
		'x-php-*',
		'x-get-message-sender-via',
		'x-source-*',
		'x-authenticated-sender',
		'x-authenticated-id'
	),
	f(
		'Disposition-Notification-To',
		'Message',
		'Sender',
		L('Read receipt request.', 'Demande d’accusé de lecture.'),
		L(
			'Answering confirms to a fraudster that the address is active.',
			'Répondre confirme à un fraudeur que l’adresse est active.'
		),
		'RFC 8098',
		'return-receipt-to',
		'x-confirm-reading-to'
	),
	f(
		'Autocrypt',
		'Message',
		'Sender',
		L(
			"The author's OpenPGP public key, used to encrypt replies.",
			'Clé publique OpenPGP de l’auteur, pour chiffrer les réponses.'
		),
		'',
		'Autocrypt 1.1',
		'openpgp'
	),
	f(
		'Comments',
		'Message',
		'Sender',
		L('Free comment or keywords.', 'Commentaire ou mots-clés libres.'),
		'',
		'RFC 5322',
		'keywords'
	),
	f(
		'Content-Language',
		'Message',
		'Sender',
		L(
			'Declared language of the message or the software.',
			'Langue déclarée du message ou du logiciel.'
		),
		L(
			"An unexpected language can give away the author's computer.",
			'Une langue inattendue peut trahir le poste de l’auteur.'
		),
		'RFC 3282',
		'accept-language'
	),
	// Trajet
	f(
		'Received',
		'Route',
		'Relay',
		L(
			'Stamp added by each server crossed: who handed over, who received, how and when. The most recent are at the top.',
			'Tampon posé par chaque serveur traversé : qui a remis, qui a reçu, comment et quand. Les plus récents sont en haut.'
		),
		L(
			'Read from bottom to top. Only those written by your own infrastructure are certain; the lowest ones may be made up.',
			'Lire de bas en haut. Seuls ceux écrits par votre propre infrastructure sont sûrs ; les plus bas peuvent être inventés.'
		),
		'RFC 5321'
	),
	f(
		'X-Received',
		'Route',
		'Relay',
		L(
			'Internal variant of Received, written by Google.',
			'Variante interne de Received, écrite par Google.'
		),
		L('Same information, with no normative value.', 'Mêmes informations, sans valeur normative.'),
		''
	),
	f(
		'X-Forwarded-To',
		'Route',
		'Relay',
		L('Automatic forwarding applied to the mailbox.', 'Transfert automatique appliqué à la boîte.'),
		L(
			'Forwarding the user does not know about may reveal a compromised mailbox.',
			'Un transfert inconnu de l’utilisateur peut révéler une boîte compromise.'
		),
		'',
		'x-forwarded-for',
		'x-forwarded-encrypted'
	),
	f(
		'Auto-Submitted',
		'Route',
		'Sender',
		L(
			'Marks an automatic reply or a generated message.',
			'Signale une réponse automatique ou un message généré.'
		),
		'',
		'RFC 3834',
		'x-auto-response-suppress',
		'x-autoreply',
		'x-autorespond'
	),
	f(
		'Delivery-Date',
		'Route',
		'Recipient',
		L('Date of delivery to the mailbox.', 'Date de dépôt dans la boîte.'),
		'',
		''
	),
	// Authentification
	f(
		'Authentication-Results',
		'Authentication',
		'Recipient',
		L(
			'Report of the SPF, DKIM and DMARC checks by the server named first. This is the most useful line of an analysis.',
			"Compte rendu des contrôles SPF, DKIM, DMARC par le serveur nommé en tête. C'est la ligne la plus utile d'une analyse."
		),
		L(
			'Make sure the server named is really yours: a sender can slip in a fake “pass” line.',
			"S'assurer que le serveur nommé est bien le vôtre : un expéditeur peut glisser une fausse ligne « pass »."
		),
		'RFC 8601',
		'x-authentication-results',
		'x-original-authentication-results'
	),
	f(
		'Received-SPF',
		'Authentication',
		'Recipient',
		L(
			'Detailed SPF result, with the IP address tested and the envelope sender.',
			'Résultat SPF détaillé, avec l’adresse IP testée et l’expéditeur d’enveloppe.'
		),
		L('Should match Authentication-Results.', 'Doit concorder avec Authentication-Results.'),
		'RFC 7208'
	),
	f(
		'DKIM-Signature',
		'Authentication',
		'Sender',
		L(
			'Cryptographic signature added by a domain (d=) with a key published in its DNS (s=). Covers the fields listed in h= and the body hash bh=.',
			"Signature cryptographique posée par un domaine (d=) avec une clé publiée dans son DNS (s=). Couvre les champs listés dans h= et l'empreinte du corps bh=."
		),
		L(
			'The d= domain should match From. Beware of l=, which allows content to be added.',
			'Le domaine d= doit correspondre au From. Se méfier de l=, qui laisse ajouter du contenu.'
		),
		'RFC 6376',
		'x-google-dkim-signature'
	),
	f(
		'DomainKey-Signature',
		'Authentication',
		'Sender',
		L('Ancestor of DKIM, abandoned.', 'Ancêtre de DKIM, abandonné.'),
		L('Ignore it.', 'À ignorer.'),
		'RFC 4870'
	),
	f(
		'ARC-Seal',
		'Authentication',
		'Relay',
		L(
			'Seal of an intermediary on the ARC chain. cv= tells whether the previous seals were valid.',
			"Sceau d'un intermédiaire sur la chaîne ARC. cv= indique si les sceaux précédents étaient valides."
		),
		L(
			'cv=fail: broken chain. Only worth something if you trust the sealer.',
			'cv=fail : chaîne rompue. N’a de valeur que si vous faites confiance au scelleur.'
		),
		'RFC 8617'
	),
	f(
		'ARC-Message-Signature',
		'Authentication',
		'Relay',
		L(
			'Signature of the message as the intermediary passed it on.',
			'Signature du message tel que l’intermédiaire l’a transmis.'
		),
		'',
		'RFC 8617'
	),
	f(
		'ARC-Authentication-Results',
		'Authentication',
		'Relay',
		L(
			'Results observed by an intermediary before it modified the message.',
			"Résultats constatés par un intermédiaire avant qu'il ne modifie le message."
		),
		L(
			'Explains a DMARC failure after going through a mailing list.',
			'Explique un échec DMARC après passage par une liste.'
		),
		'RFC 8617'
	),
	f(
		'BIMI-Selector',
		'Authentication',
		'Sender',
		L('Choice of the brand logo to display (BIMI).', 'Choix du logo de marque à afficher (BIMI).'),
		L(
			'The logo only appears if DMARC passes; it says nothing about the content.',
			'Le logo ne s’affiche que si DMARC réussit ; il ne juge pas le contenu.'
		),
		L('BIMI draft', 'Projet BIMI'),
		'bimi-indicator',
		'bimi-location'
	),
	f(
		'DKIM-Filter',
		'Authentication',
		'Relay',
		L(
			'Software that signed or checked DKIM or DMARC.',
			'Logiciel ayant signé ou vérifié DKIM ou DMARC.'
		),
		'',
		'',
		'dmarc-filter',
		'x-dkim',
		'x-dmarc-*',
		'x-spf-*'
	),
	f(
		'TLS-Required',
		'Authentication',
		'Sender',
		L(
			'Allows delivery without TLS when the value is “No”.',
			'Autorise la remise sans TLS lorsque la valeur est « No ».'
		),
		'',
		'RFC 8689',
		'tls-report-domain',
		'tls-report-submitter'
	),
	// Filtrage
	f(
		'X-Spam-Status',
		'Filtering',
		'Recipient',
		L(
			'Verdict of SpamAssassin or similar: score, threshold and rules triggered.',
			'Verdict de SpamAssassin ou équivalent : score, seuil et règles déclenchées.'
		),
		L(
			'Read the named rules rather than the score alone.',
			'Lire les règles nommées plutôt que le seul score.'
		),
		'',
		'x-spam-score',
		'x-spam-level',
		'x-spam-flag',
		'x-spam-report',
		'x-spam-*',
		'x-spamd-*',
		'x-rspamd-*',
		'x-ham-report'
	),
	f(
		'X-Virus-Scanned',
		'Filtering',
		'Relay',
		L('Mentions that an antivirus was run.', 'Mention du passage d’un antivirus.'),
		L('Can be forged: no reassurance at all.', 'Falsifiable : ne rassure en rien.'),
		'',
		'x-virus-*',
		'x-amavis-*',
		'x-clamav-*'
	),
	f(
		'X-Proofpoint-*',
		'Filtering',
		'Relay',
		L('Analysis by the Proofpoint gateway.', 'Analyse de la passerelle Proofpoint.'),
		L(
			"Present if your organisation or the sender's uses this product.",
			'Présent si votre organisation ou celle de l’expéditeur utilise ce produit.'
		),
		'',
		'x-pp-*'
	),
	f(
		'X-Mimecast-*',
		'Filtering',
		'Relay',
		L('Analysis by the Mimecast gateway.', 'Analyse de la passerelle Mimecast.'),
		'',
		''
	),
	f(
		'X-IronPort-*',
		'Filtering',
		'Relay',
		L(
			'Analysis by the Cisco Secure Email gateway.',
			'Analyse de la passerelle Cisco Secure Email.'
		),
		'',
		'',
		'ironport-*',
		'x-amp-*'
	),
	f(
		'X-Barracuda-*',
		'Filtering',
		'Relay',
		L('Analysis by the Barracuda gateway.', 'Analyse de la passerelle Barracuda.'),
		'',
		'',
		'x-asg-*',
		'x-bess-*'
	),
	f(
		'X-Gophish-*',
		'Filtering',
		'Sender',
		L(
			'Trace of GoPhish, a tool designed to simulate phishing campaigns.',
			"Trace de l'outil GoPhish, conçu pour simuler des campagnes d'hameçonnage."
		),
		L(
			'Internal exercise or real attack: ask the security team.',
			'Exercice interne ou attaque réelle : demander à l’équipe sécurité.'
		),
		'',
		'x-phishtest',
		'x-phishtest*',
		'x-threatsim*',
		'x-phishme*'
	),
	// Listes
	f(
		'List-Unsubscribe',
		'Lists and bulk mail',
		'Sender',
		L(
			'Unsubscribe link or address, shown by the mail client.',
			'Lien ou adresse de désabonnement, affiché par la messagerie.'
		),
		L(
			'Do not use it on a fraudulent message: it confirms the address.',
			'Ne pas l’utiliser sur un message frauduleux : il confirme l’adresse.'
		),
		'RFC 2369',
		'list-unsubscribe-post'
	),
	f(
		'List-ID',
		'Lists and bulk mail',
		'Relay',
		L('Stable identifier of a mailing list.', 'Identifiant stable d’une liste de diffusion.'),
		L(
			'Its presence often explains an SPF or DKIM failure.',
			'Sa présence explique souvent un échec SPF ou DKIM.'
		),
		'RFC 2919',
		'list-id'
	),
	f(
		'List-*',
		'Lists and bulk mail',
		'Relay',
		L(
			'Service addresses of the list: help, archives, subscription, posting.',
			'Adresses de service de la liste : aide, archives, inscription, publication.'
		),
		'',
		'RFC 2369',
		'mailing-list',
		'x-mailman-*',
		'x-beenthere'
	),
	f(
		'Precedence',
		'Lists and bulk mail',
		'Sender',
		L(
			'Old indicator of bulk sending (bulk, list).',
			'Ancien indicateur d’envoi en nombre (bulk, list).'
		),
		'',
		'RFC 2076'
	),
	f(
		'Feedback-ID',
		'Lists and bulk mail',
		'Sender',
		L(
			'Campaign reference, read by Gmail for complaint statistics.',
			'Référence de campagne, lue par Gmail pour les statistiques de plainte.'
		),
		L(
			'Identifies the platform and the campaign to report.',
			'Identifie la plateforme et la campagne à signaler.'
		),
		'',
		'x-feedback-id',
		'x-csa-complaints',
		'x-report-abuse*',
		'x-abuse*'
	),
	f(
		'X-SES-Outgoing',
		'Lists and bulk mail',
		'Relay',
		L(
			'Fields of a sending platform: Amazon SES, SendGrid, Mailgun, Mailchimp, Brevo…',
			'Champs d’une plateforme d’envoi : Amazon SES, SendGrid, Mailgun, Mailchimp, Brevo…'
		),
		L(
			'Lets you report the abuse to the right provider.',
			'Permet de signaler l’abus au bon prestataire.'
		),
		'',
		'x-ses-*',
		'x-sg-*',
		'x-mailgun-*',
		'x-mc-*',
		'x-mandrill-*',
		'x-sib-*',
		'x-mailin-*',
		'x-mailjet-*',
		'x-mj-*',
		'x-sfmc-*',
		'x-hs-*',
		'x-campaign*',
		'x-pm-*',
		'x-cm-*'
	),
	// Format
	f(
		'MIME-Version',
		'Format',
		'Sender',
		L(
			'Indicates a structured message (HTML, attachments). Always 1.0.',
			'Indique un message structuré (HTML, pièces jointes). Toujours 1.0.'
		),
		'',
		'RFC 2045'
	),
	f(
		'Content-Type',
		'Format',
		'Sender',
		L(
			'Kind of content: text, HTML, or a message made of several parts.',
			'Nature du contenu : texte, HTML, message composé de plusieurs parties.'
		),
		L(
			'A single “application/…” part is an attached file without text.',
			'Une partie unique « application/… » est un fichier joint sans texte.'
		),
		'RFC 2045'
	),
	f(
		'Content-Transfer-Encoding',
		'Format',
		'Sender',
		L(
			'Encoding of the body: base64, quoted-printable, 7bit.',
			'Encodage du corps : base64, quoted-printable, 7bit.'
		),
		L(
			'Base64 on plain text is sometimes used to escape filters.',
			'Base64 sur un simple texte sert parfois à échapper aux filtres.'
		),
		'RFC 2045'
	),
	f(
		'Content-*',
		'Format',
		'Sender',
		L(
			'Other properties of a message part: file name, description, identifier.',
			'Autres propriétés d’une partie du message : nom de fichier, description, identifiant.'
		),
		'',
		'RFC 2045'
	),
	// Microsoft
	f(
		'X-Forefront-Antispam-Report',
		'Microsoft',
		'Recipient',
		L(
			'Summary of Microsoft 365 filtering: category (CAT), verdict (SFV), spam level (SCL), connecting IP (CIP), country (CTRY).',
			'Synthèse du filtrage Microsoft 365 : catégorie (CAT), verdict (SFV), niveau de spam (SCL), IP de connexion (CIP), pays (CTRY).'
		),
		L(
			'Read CAT then SFV. SFV starting with SK: filtering bypassed.',
			'Lire CAT puis SFV. SFV commençant par SK : filtrage contourné.'
		),
		'Microsoft Learn'
	),
	f(
		'X-Microsoft-Antispam',
		'Microsoft',
		'Recipient',
		L(
			'Contains BCL, the complaint level associated with bulk mail.',
			'Contient BCL, le niveau de plaintes associé aux envois en nombre.'
		),
		L(
			'The higher the BCL, the more complaints the mailing generates.',
			'Plus BCL est élevé, plus l’envoi suscite de plaintes.'
		),
		'Microsoft Learn',
		'x-microsoft-antispam-*'
	),
	f(
		'X-MS-Exchange-Organization-SCL',
		'Microsoft',
		'Recipient',
		L(
			'Spam level assigned, from −1 (filtering bypassed) to 9.',
			'Niveau de spam attribué, de −1 (filtrage contourné) à 9.'
		),
		L('5 and above: classified as spam.', '5 et plus : classé indésirable.'),
		'Microsoft Learn'
	),
	f(
		'X-MS-Exchange-Organization-AuthAs',
		'Microsoft',
		'Recipient',
		L(
			'How the sender authenticated to Exchange: Internal or Anonymous.',
			"Façon dont l'émetteur s'est authentifié auprès d'Exchange : Internal ou Anonymous."
		),
		L(
			'“Anonymous” on a supposedly internal message is a strong signal.',
			'« Anonymous » sur un message censé être interne est un signal fort.'
		),
		'Microsoft Learn',
		'x-ms-exchange-crosstenant-authas'
	),
	f(
		'X-MS-Exchange-Organization-*',
		'Microsoft',
		'Recipient',
		L(
			'Fields internal to the Exchange organisation: flow, expiry, authentication source.',
			"Champs internes à l'organisation Exchange : flux, expiration, source d'authentification."
		),
		L(
			'Stripped at the boundaries: their value comes from your own organisation.',
			'Retirés aux frontières : leur valeur vient de votre propre organisation.'
		),
		'Microsoft Learn'
	),
	f(
		'X-MS-Exchange-CrossTenant-*',
		'Microsoft',
		'Relay',
		L(
			'Data exchanged between Microsoft 365 organisations: arrival time, organisation identifier.',
			"Données d'échange entre organisations Microsoft 365 : heure d'arrivée, identifiant de l'organisation."
		),
		L(
			'The identifier (id) helps recognise the originating organisation.',
			'L’identifiant (id) permet de reconnaître l’organisation d’origine.'
		),
		'Microsoft Learn'
	),
	f(
		'X-MS-Exchange-*',
		'Microsoft',
		'Relay',
		L(
			'Technical Exchange field, for diagnostics only.',
			'Champ technique d’Exchange, réservé au diagnostic.'
		),
		'',
		'Microsoft Learn',
		'x-ms-*',
		'x-exchange-*',
		'x-eop*',
		'x-forefront-*'
	),
	f(
		'X-MS-Has-Attach',
		'Microsoft',
		'Sender',
		L(
			'Presence of an attachment according to Outlook.',
			'Présence d’une pièce jointe selon Outlook.'
		),
		'',
		'',
		'x-ms-tnef-correlator'
	),
	// Proton. Valeurs relevées dans son code public et dans des messages réels.
	f(
		'X-Pm-Content-Encryption',
		'Message',
		'Recipient',
		L(
			'How Proton Mail encrypted the content. “end-to-end”: before it left the sender. “on-delivery”: when it reached Proton, as for any message from outside.',
			'Comment Proton Mail a chiffré le contenu. « end-to-end » : avant le départ de chez l’expéditeur. « on-delivery » : à l’arrivée chez Proton, comme tout message venu de l’extérieur.'
		),
		L(
			'Encryption protects the content; it does not make the sender trustworthy.',
			'Le chiffrement protège le contenu ; il ne rend pas l’expéditeur fiable.'
		)
	),
	f(
		'X-Pm-Origin',
		'Message',
		'Recipient',
		L(
			'Where the message came from according to Proton Mail: “internal” (another Proton account), “external” or “import”.',
			'Provenance du message selon Proton Mail : « internal » (un autre compte Proton), « external » ou « import ».'
		),
		L(
			'A Proton address with “external” deserves a check.',
			'Une adresse Proton avec « external » mérite une vérification.'
		)
	),
	f(
		'X-Pm-Transfer-Encryption',
		'Message',
		'Recipient',
		L(
			'TLS encryption of the connection that delivered the message to Proton Mail.',
			'Chiffrement TLS de la connexion qui a remis le message à Proton Mail.'
		)
	),
	f(
		'X-Pm-Spam-Action',
		'Filtering',
		'Recipient',
		L(
			'What the Proton Mail filter decided: “inbox”, “spam” or “phishing”.',
			'Décision du filtre de Proton Mail : « inbox », « spam » ou « phishing ».'
		),
		L(
			'More useful than the score, which is often 0 even on phishing.',
			'Plus utile que le score, souvent à 0 même pour un hameçonnage.'
		)
	),
	f(
		'X-Pm-Spamscore',
		'Filtering',
		'Recipient',
		L('Spam score given by Proton Mail.', 'Score de spam donné par Proton Mail.'),
		L(
			'0 is not reassuring: real phishing gets it too. Read X-Pm-Spam-Action.',
			'0 ne rassure pas : de vrais hameçonnages l’obtiennent aussi. Lire X-Pm-Spam-Action.'
		),
		'',
		'x-pm-spam'
	),
	f(
		'X-Pm-Recipient-Encryption',
		'Message',
		'Sender',
		L(
			'Added by Proton Mail when sending: encryption used for each recipient. “none”: sent without end-to-end encryption.',
			'Ajouté par Proton Mail à l’envoi : chiffrement utilisé pour chaque destinataire. « none » : envoyé sans chiffrement de bout en bout.'
		),
		'',
		'',
		'x-pm-recipient-authentication'
	),
	// Google
	f(
		'X-Gm-Message-State',
		'Google',
		'Relay',
		L(
			'Internal Gmail data, unreadable outside Google.',
			'Donnée interne de Gmail, illisible en dehors de Google.'
		),
		L('Shows that the message went through Gmail.', 'Indique un passage par Gmail.'),
		'',
		'x-gm-*'
	),
	f(
		'X-Google-Smtp-Source',
		'Google',
		'Relay',
		L('Internal Google data about delivery.', 'Donnée interne de Google sur la remise.'),
		'',
		'',
		'x-google-*'
	),
	f(
		'X-Google-Group-Id',
		'Google',
		'Relay',
		L(
			'Identifier of the Google group that relayed the message.',
			'Identifiant du groupe Google qui a relayé le message.'
		),
		L('Explains a rewritten From or a broken DKIM.', 'Explique un From réécrit ou un DKIM cassé.'),
		''
	),
	// Notions
	n(
		'enveloppe',
		L('Envelope and message', 'Enveloppe et message'),
		L(
			'An email has two senders. The envelope (MAIL FROM) is used for transport, like the address on the back of a letter. From is written on the letter itself. Nothing forces the two to match.',
			"Un courriel a deux expéditeurs. L'enveloppe (MAIL FROM) sert au transport, comme l'adresse au dos d'un pli. Le From est écrit sur la lettre elle-même. Rien n'oblige les deux à concorder."
		),
		L(
			'SPF checks the envelope; the reader sees From.',
			'SPF vérifie l’enveloppe ; le lecteur voit le From.'
		),
		'RFC 5321'
	),
	n(
		'spf',
		'SPF',
		L(
			'Sender Policy Framework. The envelope domain publishes in DNS the list of servers allowed to send on its behalf.',
			"Sender Policy Framework. Le domaine de l'enveloppe publie dans le DNS la liste des serveurs autorisés à envoyer en son nom."
		),
		L(
			'Breaks on forwarding, because the IP changes. Says nothing about From on its own.',
			"Se casse lors d'un transfert, car l'IP change. Ne dit rien du From à lui seul."
		),
		'RFC 7208'
	),
	n(
		'dkim',
		'DKIM',
		L(
			'DomainKeys Identified Mail. A domain signs the message with a private key; anyone can check it with the public key in DNS.',
			'DomainKeys Identified Mail. Un domaine signe le message avec une clé privée ; chacun vérifie avec la clé publique du DNS.'
		),
		L(
			'Survives forwarding, but breaks if the content changes. Any domain can sign: look at which one.',
			"Résiste au transfert, mais se casse si le contenu change. N'importe quel domaine peut signer : regarder lequel."
		),
		'RFC 6376'
	),
	n(
		'dmarc',
		'DMARC',
		L(
			'Ties From to SPF or DKIM. The domain publishes a policy: none (observe), quarantine (spam folder) or reject (refuse).',
			'Relie le From à SPF ou DKIM. Le domaine publie une politique : none (observer), quarantine (indésirables) ou reject (refuser).'
		),
		L(
			'Passes if SPF or DKIM passes and the domain is aligned with From.',
			'Réussit si SPF ou DKIM réussit et que le domaine est aligné avec le From.'
		),
		'RFC 9989'
	),
	n(
		'alignement',
		L('Alignment', 'Alignement'),
		L(
			'Match between the authenticated domain and the From domain. Relaxed: same organisational domain (mail.example.com and example.com). Strict: identical.',
			'Correspondance entre le domaine authentifié et celui du From. Souple : même domaine organisationnel (mail.exemple.fr et exemple.fr). Strict : identiques.'
		),
		L(
			'A “pass” that is not aligned proves nothing about From.',
			'Un « pass » non aligné ne prouve rien sur le From.'
		),
		'RFC 9989'
	),
	n(
		'arc',
		'ARC',
		L(
			'Authenticated Received Chain. An intermediary that modifies a message (list, gateway) records the results observed before its change.',
			'Authenticated Received Chain. Un intermédiaire qui modifie un message (liste, passerelle) consigne les résultats constatés avant sa modification.'
		),
		L(
			'Worth as much as the trust you place in the intermediary.',
			'Vaut ce que vaut la confiance accordée à l’intermédiaire.'
		),
		'RFC 8617'
	),
	n(
		'limite-de-confiance',
		L('Trust boundary', 'Limite de confiance'),
		L(
			"Last field written by the recipient's infrastructure. Above it, facts are observed; below it, they are claimed by the sender.",
			"Dernier champ écrit par l'infrastructure du destinataire. Au-dessus, les faits sont constatés ; en dessous, ils sont déclarés par l'émetteur."
		),
		L(
			'First question to ask about any header: who wrote it?',
			'Première question à se poser devant un en-tête : qui l’a écrit ?'
		),
		''
	),
	n(
		'helo',
		'HELO / EHLO',
		L(
			'Name a server gives itself at the start of an SMTP connection. Purely declarative.',
			"Nom par lequel un serveur se présente au début d'une connexion SMTP. Purement déclaratif."
		),
		L('Compare it with the reverse DNS.', 'Le comparer au DNS inverse.'),
		'RFC 5321'
	),
	n(
		'dns-inverse',
		L('Reverse DNS (PTR)', 'DNS inverse (PTR)'),
		L(
			'Name associated with an IP address by its operator. Observed by the receiving server.',
			'Nom associé à une adresse IP par son exploitant. Constaté par le serveur récepteur.'
		),
		L(
			'Missing or generic (adsl-1-2-3-4): rarely a real mail server.',
			'Absent ou générique (adsl-1-2-3-4) : rarement un vrai serveur de messagerie.'
		),
		'RFC 1035'
	),
	n(
		'mta',
		'MTA, MUA, MSA',
		L(
			"MUA: the user's software. MSA: server that accepts their messages. MTA: server that carries them from one to the next.",
			"MUA : logiciel de l'utilisateur. MSA : serveur qui accepte ses envois. MTA : serveur qui transporte de proche en proche."
		),
		'',
		'RFC 5598'
	),
	n(
		'homographe',
		L('Homograph domain', 'Domaine homographe'),
		L(
			'Domain made of characters that look identical to those of another one, for instance a Cyrillic “а”. In DNS it starts with xn--.',
			"Domaine composé de caractères visuellement identiques à ceux d'un autre, par exemple un « а » cyrillique. Dans le DNS, il commence par xn--."
		),
		L('Displaying the xn-- form settles the question.', 'Afficher la forme xn-- lève le doute.'),
		'RFC 3492'
	),
	n(
		'bec',
		L('Payment fraud (BEC)', 'Fraude au virement (BEC)'),
		L(
			'Impersonation of an executive or a supplier to obtain a payment or a change of bank details. Often without any link or attachment.',
			"Usurpation d'un dirigeant ou d'un fournisseur pour obtenir un paiement ou un changement de RIB. Souvent sans lien ni pièce jointe."
		),
		L(
			'Check by calling a number you already know, never the one in the message.',
			'Vérifier par un numéro déjà connu, jamais par celui du message.'
		),
		''
	),
	n(
		'mta-sts',
		L('MTA-STS and DANE', 'MTA-STS et DANE'),
		L(
			'Two ways for a domain to require TLS encryption on delivery.',
			'Deux moyens pour un domaine d’exiger le chiffrement TLS lors de la remise.'
		),
		'',
		'RFC 8461, RFC 7672'
	),
	n(
		'bimi',
		'BIMI',
		L(
			"Displays a brand's logo next to messages that pass DMARC with a strict policy.",
			'Affichage du logo d’une marque à côté des messages qui réussissent DMARC avec une politique stricte.'
		),
		L(
			'Vouches for the brand, not for the sincerity of the content.',
			'Atteste la marque, pas la sincérité du contenu.'
		),
		''
	)
];

const built: Partial<Record<Locale, Entry[]>> = {};
/** Entrées dans la langue du moment, construites une fois par langue. */
export const lexicon = () => (built[i18n.locale] ??= build());

const exact = new Map<string, string>();
const prefixes: [string, string][] = [];
for (const e of build())
	for (const m of e.match)
		if (m.endsWith('*')) prefixes.push([m.slice(0, -1), e.id]);
		else exact.set(m, e.id);
prefixes.sort((a, b) => b[0].length - a[0].length);

const custom = (): Entry => ({
	id: '',
	match: [],
	title: L('Custom field', 'Champ particulier'),
	group: 'Message',
	by: 'Varies',
	text: L(
		'Non-standard field, specific to a software product, a provider or an organisation.',
		'Champ non normalisé, propre à un logiciel, un prestataire ou une organisation.'
	),
	check: L(
		'Its name often points to the product that added it.',
		'Son nom désigne souvent le produit qui l’a ajouté.'
	)
});
const unknown = (): Entry => ({
	...custom(),
	title: L('Unknown field', 'Champ inconnu'),
	text: L(
		'Field missing from the glossary. It has no known effect on display or authentication.',
		"Champ absent du lexique. Il n'a pas d'effet connu sur l'affichage ou l'authentification."
	)
});

export function explain(name: string): Entry {
	const key = name.toLowerCase();
	const id = exact.get(key) ?? prefixes.find(([p]) => key.startsWith(p))?.[1];
	return lexicon().find((e) => e.id === id) ?? (key.startsWith('x-') ? custom() : unknown());
}

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export function searchLexicon(query: string, group: Group | '' = ''): Entry[] {
	const q = fold(query.trim());
	const list = lexicon().filter((e) => !group || e.group === group);
	if (!q) return list;
	const score = (e: Entry) => {
		const t = fold(e.title);
		if (t === q || e.match.includes(q)) return 0;
		if (t.startsWith(q)) return 1;
		if (
			t.includes(q) ||
			e.match.some((m) => m.includes(q) || (m.endsWith('*') && q.startsWith(m.slice(0, -1))))
		)
			return 2;
		return fold(e.text + ' ' + (e.check ?? '')).includes(q) ? 3 : 9;
	};
	return list
		.map((e) => [score(e), e] as const)
		.filter(([s]) => s < 9)
		.sort((a, b) => a[0] - b[0])
		.map(([, e]) => e);
}
