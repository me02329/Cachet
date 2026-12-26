/** Règles de détection. Chacune cite sa preuve et l'explication légitime la plus courante. */
import { L } from '#lib/i18n.svelte.ts';
import type { Analysis } from './analyze';
import { BRANDS, FREEMAIL } from './brands';
import { formatDate, formatDuration } from './date';
import {
	editDistance,
	isExternalIp,
	isIp,
	mixedScripts,
	orgDomain,
	orgLabel,
	skeleton,
	toUnicode
} from './domain';
import { all, first, type Header } from './headers';
import type { Attachment, Link } from './content';
import { compauthReason } from './microsoft';
import type { Hop } from './received';

export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const;
export type Severity = (typeof SEVERITIES)[number];
export const severityLabel = (s: Severity): string =>
	({
		critical: L('Critical', 'Critique'),
		high: L('High', 'Élevé'),
		medium: L('Medium', 'Moyen'),
		low: L('Low', 'Faible'),
		info: 'Information'
	})[s];
export const CATEGORIES = ['Spoofing', 'Authentication', 'Routing', 'Anomaly', 'Content'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Finding {
	id: string;
	severity: Severity;
	category: Category;
	title: string;
	why: string;
	/** Cause légitime fréquente ; vide si aucune n'est courante. */
	legit: string;
	evidence: { header: number | null; text: string }[];
}

type Base = Omit<Analysis, 'findings' | 'verdict'>;

/** Champs que la RFC 5322 limite à une occurrence. */
const UNIQUE = [
	'date',
	'from',
	'sender',
	'reply-to',
	'to',
	'cc',
	'bcc',
	'message-id',
	'in-reply-to',
	'references',
	'subject'
];
const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD]/u;
const BIDI = /[\u202A-\u202E\u2066-\u2069]/u;

const showHidden = (s: string) =>
	s.replace(
		new RegExp(HIDDEN, 'gu'),
		(c) => `[U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}]`
	);
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

interface Resemblance {
	target: string;
	who: string;
	/** Même aspect, à une ou deux lettres près, ou nom repris entre tirets. */
	kind: 'same' | 'near' | 'contains';
}
/** Premier domaine de `targets` que `org` imite. */
/** Hébergements où chacun publie une page sous un sous-domaine, ou un chemin, de la marque. */
const HOSTING =
	/(^|\.)(storage\.googleapis\.com|(web|r2|pages|workers)\.(app|dev)|firebaseapp\.com|run\.app|cloudfunctions\.net|(s3|s3-website)[\w.-]*\.amazonaws\.com|compute(-\d)?\.amazonaws\.com|blob\.core\.windows\.net|web\.core\.windows\.net|azurewebsites\.net|github\.io|netlify\.app|vercel\.app|glitch\.me|weebly\.com|wixsite\.com|sites\.google\.com|blogspot\.com|trycloudflare\.com|ngrok(-free)?\.(io|app|dev)|ipfs\.io|plesk\.page|000webhostapp\.com)$/;

function resembles(org: string, targets: Map<string, string>): Resemblance | null {
	if (!org || targets.has(org) || FREEMAIL.has(org)) return null;
	const uni = toUnicode(org);
	const label = orgLabel(uni) || uni;
	for (const [target, who] of targets) {
		const t = orgLabel(target);
		if (t.length < 4 || label === t) continue;
		if (skeleton(label) === skeleton(t)) return { target, who, kind: 'same' };
		const d = editDistance(plain(label), t);
		if (t.length >= 5 && (d === 1 || (d === 2 && t.length >= 9)))
			return { target, who, kind: 'near' };
		// Entre tirets, nom composé compris : « acme-nord-support » reprend « acme-nord ».
		if (t.length >= 5 && `-${skeleton(label)}-`.includes(`-${skeleton(t)}-`))
			return { target, who, kind: 'contains' };
	}
	return null;
}

export function runRules(a: Base, watched: string[], now: number): Finding[] {
	const out: Finding[] = [];
	const { message: m, auth, route } = a;
	const h = (name: string) => first(m, name);
	const ev = (x: Header | undefined, text?: string) => ({
		header: x?.index ?? null,
		text: (text ?? (x ? `${x.name}: ${x.decoded}` : '')).slice(0, 400)
	});
	const add = (
		id: string,
		severity: Severity,
		category: Category,
		title: string,
		why: string,
		legit: string,
		...evidence: { header: number | null; text: string }[]
	) => out.push({ id, severity, category, title, why, legit, evidence });

	if (!m.headers.length) return out;

	const fromH = h('from');
	const from = a.from[0];
	const fromOrg = orgDomain(a.fromDomain);
	const toOrgs = new Set([...a.to, ...a.cc].map((x) => orgDomain(x.domain)).filter(Boolean));
	/** Domaines à protéger d'une imitation : les siens d'abord, puis les marques connues. */
	const own = new Map<string, string>();
	for (const d of watched)
		if (orgDomain(d)) own.set(orgDomain(d), L('watched domain', 'domaine surveillé'));
	for (const d of toOrgs)
		if (!FREEMAIL.has(d)) own.set(d, L("recipient's domain", 'domaine du destinataire'));
	const targets = new Map(own);
	for (const b of BRANDS)
		for (const d of b.domains) if (!targets.has(orgDomain(d))) targets.set(orgDomain(d), b.name);
	const alignedDkim = auth.dkim.some((d) => d.result === 'pass' && d.align !== 'none');
	const alignedPass = auth.computed === 'pass';
	const authH = auth.retained[0]?.header ?? auth.receivedSpf?.header;
	const forwarded =
		a.isList ||
		auth.arc.some((s) =>
			s.results?.methods.some((x) => x.method === 'dmarc' && x.result === 'pass')
		);

	// ——— Usurpation ———
	const fromHeaders = all(m, 'from');
	if (fromHeaders.length > 1)
		add(
			'from-multiple',
			'critical',
			'Spoofing',
			L(
				`${fromHeaders.length} From fields in the same message`,
				`${fromHeaders.length} champs From dans le même message`
			),
			L(
				'A message has only one From. Doubling it lets a server check one while the mail client displays the other.',
				"Un message n'a qu'un From. En doubler un permet qu'un serveur en vérifie un et que le logiciel de messagerie affiche l'autre."
			),
			'',
			...fromHeaders.map((x) => ev(x))
		);
	else if (!fromHeaders.length)
		add(
			'from-missing',
			'high',
			'Spoofing',
			L('No From field', 'Champ From absent'),
			L(
				'From is mandatory: without it, DMARC has nothing to check.',
				'Le From est obligatoire : sans lui, DMARC ne peut rien vérifier.'
			),
			L('Headers copied only in part.', 'En-têtes copiés partiellement.')
		);
	else if (a.from.length > 1)
		add(
			'from-list',
			'medium',
			'Spoofing',
			L('Several addresses in From', 'Plusieurs adresses dans le From'),
			L(
				'Allowed but extremely rare; many filters only evaluate the first address.',
				"Autorisé mais rarissime ; beaucoup de filtres n'évaluent que la première adresse."
			),
			'',
			ev(fromH)
		);

	if (from) {
		const domain = a.fromDomain;
		const disguised = domain.normalize('NFKC') !== domain;
		// Sans point ou avec des signes interdits, le domaine n'existe pas sur internet. Une machine
		// interne peut écrire ainsi : seul un message venu de l'extérieur est suspect.
		if (disguised || !/^(?:[\p{L}\p{N}_-]+\.)+(?:\p{L}{2,}|xn--[a-z0-9-]+)$/u.test(domain))
			add(
				'from-domain',
				disguised || route.edge ? 'high' : 'low',
				'Spoofing',
				disguised
					? L(
							'Sender domain written with fake letters',
							'Domaine expéditeur écrit en fausses lettres'
						)
					: L('Sender domain that cannot exist', 'Domaine expéditeur qui ne peut pas exister'),
				disguised
					? L(
							`“${domain}” imitates “${domain.normalize('NFKC')}” with look-alike characters, to get past the filters.`,
							`« ${domain} » imite « ${domain.normalize('NFKC')} » avec des caractères ressemblants, pour passer les filtres.`
						)
					: L(
							`“${domain || from.address}” is not a valid internet domain: no reply could ever reach it.`,
							`« ${domain || from.address} » n'est pas un domaine internet valide : aucune réponse ne pourrait y arriver.`
						),
				L(
					'Message from an internal machine or printer.',
					"Message d'une machine ou d'une imprimante interne."
				),
				ev(fromH)
			);
		const inName = /[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/.exec(from.name.slice(0, 1000));
		if (inName && orgDomain(inName[1]) !== fromOrg)
			add(
				'name-address',
				'high',
				'Spoofing',
				L(
					'The display name contains a different address',
					'Le nom affiché contient une autre adresse'
				),
				L(
					`The recipient reads “${inName[0]}” while the message comes from ${from.address}. Many mail clients, especially on mobile, only show the name.`,
					`Le destinataire lit « ${inName[0]} » alors que le message vient de ${from.address}. Beaucoup de messageries, surtout sur mobile, ne montrent que le nom.`
				),
				L(
					'Some mailing lists rewrite From and keep the original address in the name.',
					"Certaines listes de diffusion réécrivent le From en gardant l'adresse d'origine dans le nom."
				),
				ev(fromH)
			);

		const name = plain(from.name);
		const brand = BRANDS.find((b) =>
			b.aliases.some((x) =>
				new RegExp(`(^|[^a-z0-9])${x.replace(/\./g, '\\.')}($|[^a-z0-9])`).test(name)
			)
		);
		if (
			brand &&
			fromOrg &&
			!brand.domains.some((d) => (orgDomain(d) || d) === fromOrg) &&
			orgLabel(fromOrg) !== orgLabel(brand.domains[0]!)
		)
			add(
				'name-brand',
				// « Untel via GitHub » sur une liste de diffusion : usage courant.
				a.isList && /\bvia\b/.test(name)
					? 'low'
					: FREEMAIL.has(fromOrg) || !alignedPass
						? 'high'
						: 'medium',
				'Spoofing',
				L(
					`The display name suggests ${brand.name}, the domain does not`,
					`Le nom affiché évoque ${brand.name}, pas le domaine`
				),
				L(
					`${brand.name} does not usually write from ${fromOrg}.`,
					`${brand.name} n'écrit pas habituellement depuis ${fromOrg}.`
				),
				L(
					'Partner or reseller mentioning the brand, or a brand domain missing from the built-in list.',
					'Partenaire ou revendeur qui cite la marque, domaine de la marque absent de la liste intégrée.'
				),
				ev(fromH)
			);

		if (fromOrg) {
			const uni = toUnicode(fromOrg);
			const like = resembles(fromOrg, targets);
			if (like) {
				const { target, who, kind } = like;
				const shown = uni === fromOrg ? fromOrg : `${uni} (${fromOrg})`;
				add(
					'lookalike',
					{ same: 'critical', near: 'high', contains: 'medium' }[kind] as Severity,
					'Spoofing',
					L(`Domain resembling ${target}`, `Domaine ressemblant à ${target}`),
					L(
						`${shown} ${kind === 'contains' ? 'reuses the name of' : 'is easily misread as'} ${target} (${who}). SPF, DKIM and DMARC can all pass: the fraudster owns this domain.`,
						`${shown} ${kind === 'contains' ? 'reprend le nom de' : 'se confond à la lecture avec'} ${target} (${who}). SPF, DKIM et DMARC peuvent réussir : le fraudeur possède ce domaine.`
					),
					L(
						'Secondary domain genuinely owned by the same organisation, or names that just happen to be close.',
						'Domaine secondaire réellement détenu par la même organisation, ou simple proximité de nom.'
					),
					ev(fromH)
				);
			}
			const mixed = mixedScripts(uni);
			if (uni !== fromOrg)
				add(
					'idn',
					mixed ? 'high' : 'low',
					'Spoofing',
					mixed
						? L('Domain mixing several alphabets', 'Domaine mêlant plusieurs alphabets')
						: L('Internationalised domain', 'Domaine internationalisé'),
					L(
						`${a.fromDomain} is displayed as “${toUnicode(a.fromDomain)}”.${mixed ? ' Mixing Latin letters with Cyrillic or Greek ones is a way to imitate another name.' : ''}`,
						`${a.fromDomain} s'affiche « ${toUnicode(a.fromDomain)} ».${mixed ? ' Le mélange de lettres latines et cyrilliques ou grecques sert à imiter un autre nom.' : ''}`
					),
					mixed ? '' : L('Legitimate domain with accented letters.', 'Domaine accentué légitime.'),
					ev(fromH)
				);
		}

		const to = a.to[0];
		if (to?.address && to.address.toLowerCase() === from.address.toLowerCase())
			add(
				'self',
				alignedPass ? 'info' : 'medium',
				'Spoofing',
				L('Sender and recipient are the same', 'Expéditeur et destinataire identiques'),
				L(
					'Posing as the recipient is a classic of blackmail emails (“I hacked your account”).',
					"Se faire passer pour le destinataire lui-même est un classique du chantage (« j'ai piraté votre compte »)."
				),
				L(
					'Note sent to oneself, or recipients in blind copy.',
					'Note envoyée à soi-même, destinataires en copie cachée.'
				),
				ev(fromH),
				ev(h('to'))
			);
		else if (fromOrg && toOrgs.has(fromOrg) && !FREEMAIL.has(fromOrg) && auth.computed === 'fail')
			add(
				'internal-spoof',
				'high',
				'Spoofing',
				L(
					'Supposedly internal message, not authenticated',
					'Message interne supposé, non authentifié'
				),
				L(
					`From uses ${fromOrg}, the recipient's own domain, but no aligned authentication confirms it.`,
					`Le From utilise ${fromOrg}, le domaine du destinataire, mais aucune authentification alignée ne le confirme.`
				),
				L(
					'Internal application or printer sending outside the official mail system.',
					'Application ou imprimante interne qui envoie sans passer par la messagerie officielle.'
				),
				ev(fromH),
				ev(authH)
			);
	}

	const reply = a.replyTo[0];
	if (reply?.domain && fromOrg && orgDomain(reply.domain) !== fromOrg) {
		const free = FREEMAIL.has(orgDomain(reply.domain)) && !FREEMAIL.has(fromOrg);
		const replyOrg = orgDomain(reply.domain);
		const like = FREEMAIL.has(replyOrg)
			? null
			: resembles(
					replyOrg,
					new Map([[fromOrg, L('displayed sender', 'expéditeur affiché')], ...targets])
				);
		if (like && like.kind !== 'contains')
			add(
				'reply-lookalike',
				'high',
				'Spoofing',
				L(
					`Replies go to a domain resembling ${like.target}`,
					`Les réponses partent vers un domaine ressemblant à ${like.target}`
				),
				L(
					`A reply would go to ${reply.address}, easily misread as ${like.target} (${like.who}). Typical of a hijacked conversation: the message may come from the real mailbox, compromised, while the answers reach the fraudster.`,
					`Une réponse irait à ${reply.address}, qui se confond à la lecture avec ${like.target} (${like.who}). Typique d'un échange détourné : le message peut venir de la vraie boîte, compromise, et les réponses arriver chez le fraudeur.`
				),
				L(
					'Two genuine domains of the same organisation with close names.',
					'Deux vrais domaines de la même organisation aux noms proches.'
				),
				ev(h('reply-to')),
				ev(fromH)
			);
		else if (!a.isList || free)
			add(
				'reply-to',
				free ? 'high' : 'low',
				'Spoofing',
				free
					? L(
							'Replies go to a free webmail address',
							'Les réponses partent vers une messagerie grand public'
						)
					: L('Replies go to another domain', 'Les réponses partent vers un autre domaine'),
				L(
					`The message comes from ${fromOrg}, but a reply would go to ${reply.address}. This is how CEO fraud and changed bank details usually work.`,
					`Le message vient de ${fromOrg}, mais une réponse irait à ${reply.address}. C'est le mécanisme habituel des fraudes au président et au changement de RIB.`
				),
				L(
					"Mailing or support tool, or a contact form that puts the requester's address in Reply-To.",
					"Outil d'envoi, de support ou formulaire de contact qui remet l'adresse du demandeur en Reply-To."
				),
				ev(h('reply-to')),
				ev(fromH)
			);
	}
	const rp = a.returnPath;
	if (rp?.domain && fromOrg && orgDomain(rp.domain) !== fromOrg)
		add(
			'return-path',
			alignedDkim || a.isList ? 'info' : 'low',
			'Spoofing',
			L('The envelope uses another domain', "L'enveloppe utilise un autre domaine"),
			L(
				`Return-Path points to ${orgDomain(rp.domain) || rp.domain}, From to ${fromOrg}.`,
				`Le Return-Path pointe vers ${orgDomain(rp.domain) || rp.domain}, le From vers ${fromOrg}.`
			),
			L(
				'Very common: sending platforms, mailing lists.',
				"Très courant : plateformes d'envoi, listes de diffusion."
			),
			ev(h('return-path')),
			ev(fromH)
		);
	const sender = a.sender[0];
	if (sender?.domain && fromOrg && orgDomain(sender.domain) !== fromOrg)
		add(
			'sender',
			'info',
			'Spoofing',
			L('Sent “on behalf of” someone else', "Envoyé « de la part de » quelqu'un d'autre"),
			L(`The Sender field names ${sender.address}.`, `Le champ Sender désigne ${sender.address}.`),
			L(
				'Delegated sending, or an email marketing platform.',
				"Délégation d'envoi, plateforme d'e-mailing."
			),
			ev(h('sender'))
		);

	// ——— Authentification ———
	const spf = auth.spf;
	const dmarcResult = auth.dmarc?.result;
	if (dmarcResult === 'fail') {
		const strong =
			['reject', 'quarantine'].includes(auth.dmarc!.policy) ||
			/reject|quarantine/.test(auth.dmarc!.action);
		add(
			'dmarc-fail',
			forwarded ? 'medium' : strong ? 'critical' : 'high',
			'Authentication',
			L('DMARC failed', 'DMARC en échec'),
			L(
				`Neither SPF nor DKIM confirms ${a.fromDomain || 'the From domain'}.${strong ? ' Yet this domain asks for such messages to be rejected or quarantined.' : ''}`,
				`Ni SPF ni DKIM ne confirment ${a.fromDomain || 'le domaine du From'}.${strong ? ' Ce domaine demande pourtant le rejet ou la quarantaine de tels messages.' : ''}`
			),
			forwarded
				? L(
						'This message went through a mailing list or a forward, which often breaks SPF and DKIM.',
						'Ce message est passé par une liste ou un transfert, qui casse souvent SPF et DKIM.'
					)
				: L(
						'Automatic forwarding, mailing list, or a misconfigured third-party tool.',
						'Transfert automatique, liste de diffusion, outil tiers mal configuré.'
					),
			ev(authH)
		);
	} else if (
		!auth.dmarc &&
		auth.computed === 'fail' &&
		(spf?.result === 'pass' || auth.dkim.some((d) => d.result === 'pass'))
	)
		add(
			'unaligned',
			forwarded ? 'low' : 'medium',
			'Authentication',
			L('Authenticated, but for another domain', 'Authentifié, mais pour un autre domaine'),
			L(
				`SPF or DKIM passes for a domain unrelated to ${a.fromDomain}. Anyone can authenticate their own domain.`,
				`SPF ou DKIM réussit pour un domaine sans rapport avec ${a.fromDomain}. N'importe qui peut authentifier son propre domaine.`
			),
			L(
				"Sending platform that does not sign in its customer's name.",
				"Plateforme d'envoi sans signature au nom du client."
			),
			ev(authH)
		);
	if (
		dmarcResult &&
		['pass', 'fail'].includes(dmarcResult) &&
		auth.computed !== 'unknown' &&
		dmarcResult !== auth.computed
	)
		add(
			'dmarc-mismatch',
			'medium',
			'Authentication',
			L('Inconsistent DMARC result', 'Résultat DMARC incohérent'),
			L(
				`The server reports dmarc=${dmarcResult}, but the SPF and DKIM results read here give ${auth.computed}.`,
				`Le serveur annonce dmarc=${dmarcResult}, mais les résultats SPF et DKIM lus donnent ${auth.computed}.`
			),
			L(
				'Strict alignment required by the domain, a local override, or results spread over several fields.',
				'Alignement strict exigé par le domaine, dérogation locale, ou résultats répartis dans plusieurs champs.'
			),
			ev(authH)
		);
	if (spf && ['fail', 'softfail'].includes(spf.result))
		add(
			'spf-fail',
			alignedDkim ? 'info' : spf.result === 'fail' ? 'medium' : 'low',
			'Authentication',
			spf.result === 'fail'
				? L('SPF failed', 'SPF en échec')
				: L('SPF soft-failed', 'SPF en échec souple'),
			L(
				`${spf.domain || 'The envelope domain'} does not authorise ${spf.ip || 'this server'} to send on its behalf.`,
				`${spf.domain || "Le domaine de l'enveloppe"} n'autorise pas ${spf.ip || 'ce serveur'} à envoyer en son nom.`
			),
			alignedDkim
				? L(
						'DKIM passes: forwarding explains the SPF failure.',
						"DKIM réussit : un transfert explique l'échec SPF."
					)
				: L(
						'Forwarded message, or a provider missing from the SPF record.',
						"Message transféré, ou prestataire oublié dans l'enregistrement SPF."
					),
			ev(authH)
		);
	const badDkim = auth.dkim.filter((d) => d.result === 'fail');
	if (badDkim.length)
		add(
			'dkim-fail',
			alignedDkim ? 'info' : 'medium',
			'Authentication',
			L('Invalid DKIM signature', 'Signature DKIM invalide'),
			L(
				`Signature of ${badDkim.map((d) => d.domain || 'unknown domain').join(', ')}: the message changed after signing, or the signature is fake.`,
				`Signature de ${badDkim.map((d) => d.domain || 'domaine inconnu').join(', ')} : le message a changé après signature, ou la signature est fausse.`
			),
			L(
				'Mailing list or antivirus adding a banner, or a key renewed since sending.',
				"Liste ou antivirus qui ajoute un bandeau, clé renouvelée depuis l'envoi."
			),
			ev(authH)
		);
	const errors = [spf?.result, dmarcResult, ...auth.dkim.map((d) => d.result)].filter(
		(r) => r === 'temperror' || r === 'permerror'
	);
	if (errors.length)
		add(
			'auth-error',
			'low',
			'Authentication',
			L('Error during authentication', "Erreur pendant l'authentification"),
			L(
				'temperror: DNS did not answer. permerror: the published record is invalid.',
				"temperror : le DNS n'a pas répondu. permerror : l'enregistrement publié est invalide."
			),
			L(
				'Temporary DNS incident, or a syntax error in a record.',
				'Incident DNS passager, faute de syntaxe dans un enregistrement.'
			),
			ev(authH)
		);
	if (!authH && a.route.hops.length)
		add(
			'auth-missing',
			'low',
			'Authentication',
			L('No usable authentication result', "Aucun résultat d'authentification exploitable"),
			L(
				'No trusted server wrote an Authentication-Results or Received-SPF field.',
				"Aucun champ Authentication-Results ou Received-SPF n'a été écrit par un serveur de confiance."
			),
			L(
				'Internal message, draft, sent item, or a server that does not record its results.',
				'Message interne, brouillon, éléments envoyés, serveur qui ne note pas ses résultats.'
			)
		);
	else if (auth.trust === 'unconfirmed')
		add(
			'auth-unknown',
			'low',
			'Authentication',
			L(
				'Origin of the authentication results to be confirmed',
				"Auteur des résultats d'authentification à confirmer"
			),
			L(
				`${auth.server || 'An unnamed server'} reports these results, but nothing proves they come from the receiving server${route.receiver ? ` (${route.receiver})` : ''}: unrelated name, or a position the sender could have written to.`,
				`${auth.server || 'Un serveur non nommé'} annonce ces résultats, sans certitude qu'ils viennent du serveur de réception${route.receiver ? ` (${route.receiver})` : ''} : nom sans rapport, ou emplacement que l'émetteur a pu remplir.`
			),
			L(
				'Security gateway in front of the mail system: add it to the trusted servers.',
				"Passerelle de sécurité placée devant la messagerie : l'ajouter aux serveurs de confiance."
			),
			ev(authH)
		);
	const forged = auth.unverifiable.filter(
		(r) =>
			r.header.index > (route.edge?.header.index ?? Infinity) &&
			r.methods.some((x) => x.result === 'pass')
	);
	if (forged.length) {
		const same = forged.some((r) => r.server && orgDomain(r.server) === route.receiver);
		add(
			'auth-forged',
			same ? 'high' : 'info',
			'Authentication',
			same
				? L(
						'Authentication result probably forged',
						"Résultat d'authentification probablement forgé"
					)
				: L(
						'Authentication results that cannot be verified',
						"Résultats d'authentification non vérifiables"
					),
			same
				? L(
						`A field in the name of ${route.receiver} sits below the trust boundary, where only the sender could have written it.`,
						`Un champ au nom de ${route.receiver} se trouve sous la limite de confiance, là où seul l'émetteur a pu l'écrire.`
					)
				: L(
						'These fields were already in the message when it arrived: the sender may have made them up. They are ignored.',
						"Ces champs étaient déjà dans le message à son arrivée : l'émetteur a pu les inventer. Ils ne sont pas pris en compte."
					),
			same
				? L(
						'Message that left the same infrastructure and came back.',
						'Message ressorti puis revenu dans la même infrastructure.'
					)
				: L(
						'Results recorded by an intermediate relay.',
						'Résultats notés par un relais intermédiaire.'
					),
			...forged.map((r) => ev(r.header))
		);
	}
	for (const s of auth.signatures) {
		const e = ev(s.header, `DKIM-Signature: d=${s.domain}; s=${s.selector}; a=${s.algorithm}`);
		if (s.signedHeaders.length && !s.signedHeaders.includes('from'))
			add(
				'dkim-nofrom',
				'high',
				'Authentication',
				L('DKIM signature that does not cover From', 'Signature DKIM qui ne couvre pas le From'),
				L(
					'The standard requires it: otherwise the displayed sender can be changed without breaking the signature.',
					"La norme l'exige : sans lui, l'expéditeur affiché est modifiable sans casser la signature."
				),
				'',
				e
			);
		if (s.tags.l !== undefined)
			add(
				'dkim-length',
				'medium',
				'Authentication',
				L(
					'DKIM signature limited to part of the body',
					'Signature DKIM limitée à une partie du corps'
				),
				L(
					`l=${s.tags.l}: content can be added after this limit without invalidating the signature.`,
					`l=${s.tags.l} : du contenu peut être ajouté après cette limite sans invalider la signature.`
				),
				L(
					'Old configuration designed for mailing lists.',
					'Ancienne configuration pensée pour les listes de diffusion.'
				),
				e
			);
		if (s.algorithm === 'rsa-sha1')
			add(
				'dkim-sha1',
				'medium',
				'Authentication',
				L('DKIM signature using SHA-1', 'Signature DKIM en SHA-1'),
				L(
					'Abandoned algorithm (RFC 8301): the signature should no longer be accepted.',
					'Algorithme abandonné (RFC 8301) : la signature ne doit plus être acceptée.'
				),
				L('Old server.', 'Serveur ancien.'),
				e
			);
		const arrival = route.hops.at(-1)?.date?.epoch ?? now;
		if (s.expiresAt && s.expiresAt < arrival)
			add(
				'dkim-expired',
				'medium',
				'Authentication',
				L('DKIM signature expired on arrival', 'Signature DKIM expirée à la réception'),
				L(
					`Expired on ${formatDate(s.expiresAt)}. A signed message can be replayed in bulk long afterwards.`,
					`Expirée le ${formatDate(s.expiresAt)}. Un message signé peut être rejoué en masse longtemps après.`
				),
				L('Heavily delayed delivery.', 'Livraison très retardée.'),
				e
			);
	}
	if (auth.compauth?.result === 'fail')
		add(
			'compauth',
			forwarded ? 'medium' : 'high',
			'Authentication',
			L(
				'Microsoft composite authentication failed',
				'Authentification composite Microsoft en échec'
			),
			L(
				`Code ${auth.compauth.reason}: ${compauthReason(auth.compauth.reason)}.`,
				`Code ${auth.compauth.reason} : ${compauthReason(auth.compauth.reason).toLowerCase()}.`
			),
			L(
				'Legitimate domain without SPF, DKIM or DMARC.',
				'Domaine légitime sans SPF, DKIM ni DMARC.'
			),
			ev(authH)
		);
	if (auth.arc.some((s) => s.cv === 'fail'))
		add(
			'arc-fail',
			'low',
			'Authentication',
			L('Broken ARC chain', 'Chaîne ARC rompue'),
			L(
				'An intermediary found that the previous seals are no longer valid.',
				'Un intermédiaire a constaté que les sceaux précédents ne sont plus valides.'
			),
			L('Relay that modifies the message.', 'Relais qui modifie le message.'),
			ev(h('arc-seal'))
		);
	const cat = a.microsoft.find((f) => f.key === 'CAT');
	const ffH = h('x-forefront-antispam-report');
	if (cat?.tone === 'bad')
		add(
			'ms-cat',
			'high',
			'Authentication',
			L(
				`Microsoft 365: ${cat.meaning.toLowerCase()}`,
				`Microsoft 365 : ${cat.meaning.toLowerCase()}`
			),
			L(
				`The mail protection classified this message as CAT:${cat.value}.`,
				`La protection de messagerie a classé ce message CAT:${cat.value}.`
			),
			L('False positive of the filter.', 'Faux positif du filtre.'),
			ev(ffH)
		);
	const skip =
		a.microsoft.find((f) => f.key === 'SFV' && f.tone === 'warn') ??
		a.microsoft.find((f) => f.key === 'IPV' && f.tone === 'warn');
	if (skip)
		add(
			'ms-skip',
			'low',
			'Authentication',
			L('Microsoft 365 filtering bypassed', 'Filtrage Microsoft 365 contourné'),
			L(
				`${skip.meaning} (${skip.key}:${skip.value}). The message did not go through the usual checks.`,
				`${skip.meaning} (${skip.key}:${skip.value}). Le message n'a pas subi le contrôle habituel.`
			),
			L(
				'Exception set by the administrator or the user.',
				"Exception voulue par l'administrateur ou l'utilisateur."
			),
			ev(ffH)
		);

	// ——— Acheminement ———
	const hops = route.hops;
	const hev = (x: Hop) =>
		ev(x.header, L(`Hop ${x.n} — ${x.header.value}`, `Saut ${x.n} — ${x.header.value}`));
	if (!hops.length)
		add(
			'no-received',
			'low',
			'Routing',
			L('No server crossed', 'Aucun serveur traversé'),
			L(
				'No Received field: the message never travelled, or its headers are incomplete.',
				"Aucun champ Received : le message n'a pas circulé, ou ses en-têtes sont incomplets."
			),
			L('Draft, sent item, partial copy.', 'Brouillon, élément envoyé, copie partielle.')
		);
	const edge = route.edge;
	if (edge) {
		if (edge.rdnsUnknown)
			add(
				'no-rdns',
				'medium',
				'Routing',
				L('The sending server has no reverse DNS', "Le serveur d'envoi n'a pas de DNS inverse"),
				L(
					`${edge.ip ?? 'This address'} has no associated name. Serious mail servers have one.`,
					`${edge.ip ?? 'Cette adresse'} n'a pas de nom associé. Les serveurs de messagerie sérieux en ont un.`
				),
				L(
					'Small misconfigured server, or a DNS failure on reception.',
					'Petit serveur mal configuré, panne DNS à la réception.'
				),
				hev(edge)
			);
		if (
			edge.helo &&
			(isIp(edge.helo) || /^(localhost|localhost\.localdomain|user|ylmf-pc)$/.test(edge.helo))
		)
			add(
				'helo-odd',
				'medium',
				'Routing',
				L('The sending server introduces itself badly', "Le serveur d'envoi se présente mal"),
				L(
					`HELO “${edge.helo}” instead of a domain name: typical of an infected computer or a script.`,
					`HELO « ${edge.helo} » au lieu d'un nom de domaine : typique d'un poste infecté ou d'un script.`
				),
				L(
					'Application or connected device sending directly.',
					'Application ou objet connecté qui envoie directement.'
				),
				hev(edge)
			);
		else if (edge.helo && edge.rdns && orgDomain(edge.helo) !== orgDomain(edge.rdns))
			add(
				'helo-rdns',
				'low',
				'Routing',
				L('Announced name differs from reverse DNS', 'Nom annoncé différent du DNS inverse'),
				L(
					`The server calls itself ${edge.helo}, but its address belongs to ${edge.rdns}.`,
					`Le serveur s'annonce ${edge.helo}, mais son adresse correspond à ${edge.rdns}.`
				),
				L('Shared hosting, rented server.', 'Hébergement mutualisé, serveur loué.'),
				hev(edge)
			);
	}
	hops.forEach((x, i) => {
		if (x.delay !== null && x.delay < -60_000)
			add(
				'negative-delay',
				x.delay < -3_600_000 ? 'medium' : 'low',
				'Routing',
				L(`Hop ${x.n} goes back in time`, `Le saut ${x.n} remonte le temps`),
				L(
					`Timestamped ${formatDuration(-x.delay)} before the previous hop.`,
					`Horodaté ${formatDuration(-x.delay)} avant le saut précédent.`
				),
				L(
					'Badly set clock. Beyond an hour, an invented hop is more likely.',
					"Horloge mal réglée. Au-delà d'une heure, un saut inventé est plus probable."
				),
				hev(x)
			);
		else if (x.delay !== null && x.delay > 3_600_000)
			add(
				'long-delay',
				x.delay > 86_400_000 ? 'low' : 'info',
				'Routing',
				L(
					`${formatDuration(x.delay)} wait before hop ${x.n}`,
					`${formatDuration(x.delay)} d'attente avant le saut ${x.n}`
				),
				L(
					'The message stayed in a queue or in quarantine.',
					'Le message est resté en file ou en quarantaine.'
				),
				L(
					'Greylisting, unavailable server, scheduled sending.',
					'Liste grise, serveur indisponible, envoi programmé.'
				),
				hev(x)
			);
		if (x.encryption === 'cleartext' && x.ip && isExternalIp(x.ip))
			add(
				'cleartext',
				'low',
				'Routing',
				L(`Hop ${x.n} with no encryption reported`, `Saut ${x.n} sans chiffrement annoncé`),
				L(
					`${x.protocol}: the message may have travelled in cleartext between ${x.rdns ?? x.helo ?? x.ip} and ${x.by ?? '?'}.`,
					`${x.protocol} : le message a pu circuler en clair entre ${x.rdns ?? x.helo ?? x.ip} et ${x.by ?? '?'}.`
				),
				L(
					'Old server, or one that does not record TLS.',
					'Serveur ancien, ou qui ne note pas TLS.'
				),
				hev(x)
			);
		const next = hops[i + 1];
		if (next && !x.trusted && x.by && (next.rdns ?? next.helo)) {
			const names = [next.rdns, next.helo].map(orgDomain).filter(Boolean);
			if (orgDomain(x.by) && names.length && !names.includes(orgDomain(x.by)))
				add(
					'chain-gap',
					'low',
					'Routing',
					L(`Gap between hops ${x.n} and ${next.n}`, `Rupture entre les sauts ${x.n} et ${next.n}`),
					L(
						`Received by ${x.by}, then picked up by ${next.rdns ?? next.helo}. A fake Received added by the sender leaves this kind of gap.`,
						`Reçu par ${x.by}, puis repris par ${next.rdns ?? next.helo}. Un faux Received ajouté par l'émetteur produit ce type de trou.`
					),
					L(
						'Same operator under several domains, or a relay that does not record its passage.',
						'Même exploitant sous plusieurs domaines, relais qui ne note pas son passage.'
					),
					hev(x),
					hev(next)
				);
		}
	});
	const visits = new Map<string, number>();
	for (const x of hops) if (x.by && !isIp(x.by)) visits.set(x.by, (visits.get(x.by) ?? 0) + 1);
	const loop = [...visits].find(([, n]) => n >= 4);
	if (loop)
		add(
			'loop',
			'low',
			'Routing',
			L('Possible mail loop', 'Possible boucle de messagerie'),
			L(
				`${loop[0]} appears ${loop[1]} times on the route.`,
				`${loop[0]} apparaît ${loop[1]} fois dans le trajet.`
			),
			L('Successive filters on the same machine.', 'Filtres successifs sur la même machine.')
		);
	if (hops.length > 15)
		add(
			'many-hops',
			'low',
			'Routing',
			L(`${hops.length} servers crossed`, `${hops.length} serveurs traversés`),
			L('A normal route has fewer than ten.', 'Un trajet normal en compte moins de dix.'),
			L('Chained forwarding.', 'Transferts en chaîne.')
		);
	const last = hops.at(-1);
	if (last?.date && last.date.epoch > now + 86_400_000)
		add(
			'future',
			'medium',
			'Routing',
			L('Reception dated in the future', 'Réception datée dans le futur'),
			formatDate(last.date.epoch, last.date.offset),
			L(
				'Clock of this computer or of the server badly set.',
				'Horloge de ce poste ou du serveur mal réglée.'
			),
			hev(last)
		);

	// ——— Anomalies ———
	for (const name of UNIQUE) {
		const list = all(m, name);
		if (name !== 'from' && list.length > 1)
			add(
				'duplicate',
				'medium',
				'Anomaly',
				L(
					`${list[0]!.name} field present ${list.length} times`,
					`Champ ${list[0]!.name} présent ${list.length} fois`
				),
				L(
					'The standard allows only one. Depending on the software, the one displayed may not be the one DKIM signed.',
					"La norme n'en admet qu'un. Selon le logiciel, ce n'est pas le même qui s'affiche, ni celui que DKIM a signé."
				),
				L('Faulty sending tool.', 'Outil d’envoi défectueux.'),
				...list.map((x) => ev(x))
			);
	}
	const dateH = h('date');
	if (!dateH)
		add(
			'date-missing',
			'low',
			'Anomaly',
			L('No Date field', 'Champ Date absent'),
			L('Mandatory field.', 'Champ obligatoire.'),
			L('Incomplete headers, or a sending script.', 'En-têtes incomplets, script d’envoi.')
		);
	else if (!a.date)
		add(
			'date-invalid',
			'medium',
			'Anomaly',
			L('Unreadable date', 'Date illisible'),
			L('The format does not follow the standard.', 'Le format ne respecte pas la norme.'),
			L('Home-made sending script.', 'Script d’envoi maison.'),
			ev(dateH)
		);
	else {
		if (a.date.weekdayMismatch)
			add(
				'date-weekday',
				'medium',
				'Anomaly',
				L('Wrong day of the week', 'Jour de la semaine faux'),
				L(
					'The day written does not match the date: it was put together by hand or by a script.',
					'Le jour écrit ne correspond pas à la date : elle a été composée à la main ou par un script.'
				),
				'',
				ev(dateH)
			);
		const start = hops.find((x) => x.date)?.date?.epoch;
		if (start !== undefined && Math.abs(start - a.date.epoch) > 86_400_000)
			add(
				'date-gap',
				a.date.epoch > start ? 'medium' : 'low',
				'Anomaly',
				L('Date written far from departure', "Date d'écriture éloignée du départ"),
				L(
					`${formatDuration(Math.abs(start - a.date.epoch))} between Date (${formatDate(a.date.epoch, a.date.offset)}) and the first server.`,
					`${formatDuration(Math.abs(start - a.date.epoch))} entre la Date (${formatDate(a.date.epoch, a.date.offset)}) et le premier serveur.`
				),
				L(
					'Scheduled sending, old draft, resent message.',
					'Envoi programmé, brouillon ancien, message renvoyé.'
				),
				ev(dateH)
			);
	}
	const midH = h('message-id');
	if (!midH)
		add(
			'mid-missing',
			'low',
			'Anomaly',
			L('No Message-ID field', 'Champ Message-ID absent'),
			L(
				'Mail clients always generate one.',
				'Les logiciels de messagerie en génèrent toujours un.'
			),
			L('Script or connected device.', 'Script ou objet connecté.')
		);
	else if (!/^<[^<>\s@]+@[^<>\s@]+>$/.test(a.messageId))
		add(
			'mid-bad',
			'low',
			'Anomaly',
			L('Malformed Message-ID', 'Message-ID mal formé'),
			L('Expected form: <identifier@domain>.', 'Forme attendue : <identifiant@domaine>.'),
			L('Sloppy software.', 'Logiciel peu rigoureux.'),
			ev(midH)
		);
	else {
		const d = orgDomain(a.messageId.slice(a.messageId.lastIndexOf('@') + 1, -1));
		const known = [
			fromOrg,
			orgDomain(rp?.domain),
			orgDomain(sender?.domain),
			...auth.signatures.map((s) => orgDomain(s.domain))
		];
		if (d && !known.includes(d))
			add(
				'mid-domain',
				'info',
				'Anomaly',
				L('Message-ID from another domain', "Message-ID d'un autre domaine"),
				L(
					`Created by ${d}, unrelated to the announced domains.`,
					`Créé par ${d}, sans lien avec les domaines annoncés.`
				),
				L('Sending platform, hosted mail.', "Plateforme d'envoi, messagerie hébergée."),
				ev(midH)
			);
	}
	for (const name of ['from', 'subject', 'reply-to', 'to']) {
		const x = h(name);
		if (!x) continue;
		if (HIDDEN.test(x.decoded)) {
			const bidi = BIDI.test(x.decoded);
			add(
				'hidden-chars',
				bidi ? 'high' : 'medium',
				'Anomaly',
				L(`Invisible characters in ${x.name}`, `Caractères invisibles dans ${x.name}`),
				bidi
					? L(
							'Some characters change the reading direction: the text displayed is not the real text.',
							"Des caractères changent le sens de lecture : le texte affiché n'est pas le texte réel."
						)
					: L(
							'They are used to fool filters by splitting keywords.',
							'Ils servent à tromper les filtres en coupant des mots-clés.'
						),
				bidi
					? L('Arabic or Hebrew text.', 'Texte arabe ou hébreu.')
					: L(
							'Compound emojis, or soft hyphens inserted by a marketing tool.',
							'Émojis composés, césures insérées par un outil marketing.'
						),
				ev(x, `${x.name}: ${showHidden(x.decoded)}`)
			);
		}
		const mix = name === 'subject' || name === 'from' ? mixedScripts(x.decoded) : null;
		if (mix)
			add(
				'mixed-text',
				'medium',
				'Anomaly',
				L(`Mixed alphabets in ${x.name}`, `Alphabets mélangés dans ${x.name}`),
				L(
					`“${mix}” mixes Latin letters with Cyrillic or Greek ones that look identical.`,
					`« ${mix} » mêle des lettres latines et cyrilliques ou grecques d'apparence identique.`
				),
				L('Product name or scientific notation.', 'Nom de produit ou notation scientifique.'),
				ev(x)
			);
	}
	if (/^\s*(re|fwd?|tr|rép)\s*:/i.test(a.subject) && !h('in-reply-to') && !h('references'))
		add(
			'fake-reply',
			'low',
			'Anomaly',
			L('Reply or forward without a thread', 'Réponse ou transfert sans fil de discussion'),
			L(
				'The subject starts like a reply, but nothing links it to an earlier exchange. A common way to fake a conversation.',
				"L'objet commence comme une réponse, mais rien ne la relie à un échange antérieur. Procédé courant pour simuler une conversation."
			),
			L(
				'Subject typed by hand, or software that omits References.',
				'Objet saisi à la main, logiciel qui omet References.'
			),
			ev(h('subject'))
		);
	const script = m.headers.find((x) =>
		/^x-(php-(originating-)?script|php-filename|get-message-sender-via|source-script)$/.test(x.key)
	);
	if (script)
		add(
			'php',
			'medium',
			'Anomaly',
			L('Sent by a website script', 'Envoyé par un script de site web'),
			L(
				'A compromised website is a frequent source of phishing.',
				"Un site compromis est une source fréquente d'hameçonnage."
			),
			L('Contact form, online shop.', 'Formulaire de contact, boutique en ligne.'),
			ev(script)
		);
	const tool = m.headers.find(
		(x) =>
			/^x-(gophish|phishtest|king-?phisher|threatsim|phishme|sophos-phish)/.test(x.key) ||
			(x.key === 'x-mailer' && /gophish|king ?phisher|sendinblaster|leaf ?phpmailer/i.test(x.value))
	);
	if (tool)
		add(
			'phish-tool',
			'high',
			'Anomaly',
			L('Trace of a phishing campaign tool', "Trace d'un outil de campagne d'hameçonnage"),
			L(
				'This field is specific to simulation tools, which are also misused for real attacks.',
				'Ce champ est propre à des outils de simulation, aussi détournés pour de vraies attaques.'
			),
			L(
				'Awareness exercise organised by your company.',
				'Exercice de sensibilisation organisé par votre entreprise.'
			),
			ev(tool)
		);
	const mailer = h('x-mailer');
	if (mailer && /phpmailer|swiftmailer|python|curl/i.test(mailer.value))
		add(
			'script-mailer',
			'info',
			'Anomaly',
			L('Sent by a software library', 'Envoyé par une bibliothèque logicielle'),
			L(
				`${mailer.value}: the message comes from a program, not from a mail client.`,
				`${mailer.value} : le message vient d'un programme, pas d'une messagerie.`
			),
			L('Legitimate automatic notification.', 'Notification automatique légitime.'),
			ev(mailer)
		);
	const spam = m.headers.find(
		(x) =>
			(x.key === 'x-spam-flag' && /^yes/i.test(x.value)) ||
			(x.key === 'x-spam-status' && /^yes/i.test(x.value))
	);
	if (spam)
		add(
			'spam-flag',
			'medium',
			'Anomaly',
			L('Marked as spam by a filter', 'Classé indésirable par un filtre'),
			L(
				'A spam filter on the way flagged this message.',
				'Un filtre antispam traversé a marqué ce message.'
			),
			L('False positive.', 'Faux positif.'),
			ev(spam)
		);
	if (!h('to') && !h('cc'))
		add(
			'no-recipient',
			'low',
			'Anomaly',
			L('No visible recipient', 'Aucun destinataire visible'),
			L(
				'Sent in blind copy, common in mass mailings.',
				'Envoi en copie cachée, fréquent dans les envois massifs.'
			),
			L('Deliberately discreet mailing.', 'Diffusion discrète volontaire.')
		);
	else if (/undisclosed|non divulgu/i.test(h('to')?.value ?? ''))
		add(
			'undisclosed',
			'low',
			'Anomaly',
			L('Hidden recipients', 'Destinataires masqués'),
			L('The message was sent in blind copy.', 'Le message a été envoyé en copie cachée.'),
			L('Deliberately discreet mailing.', 'Diffusion discrète volontaire.'),
			ev(h('to'))
		);
	if (h('bcc'))
		add(
			'bcc',
			'info',
			'Anomaly',
			L('Visible Bcc field', 'Champ Bcc visible'),
			L('This field should be removed before sending.', 'Ce champ doit disparaître avant l’envoi.'),
			L('Sent item, archive.', 'Élément envoyé, archive.'),
			ev(h('bcc'))
		);
	if (m.junk.length)
		add(
			'junk',
			'low',
			'Anomaly',
			L(
				`${m.junk.length} malformed line${m.junk.length > 1 ? 's' : ''}`,
				`${m.junk.length} ligne${m.junk.length > 1 ? 's' : ''} hors format`
			),
			L(
				'These lines are neither a field nor the continuation of one.',
				"Ces lignes ne sont ni un champ ni la suite d'un champ."
			),
			L('Imperfect copy and paste.', 'Copier-coller imparfait.'),
			...m.junk.slice(0, 5).map((text) => ({ header: null, text }))
		);
	contentRules();
	if (m.truncated)
		add(
			'truncated',
			'info',
			'Anomaly',
			L('Partial reading', 'Lecture limitée'),
			L(
				'The headers exceed the maximum size: the end was not read.',
				"Les en-têtes dépassent la taille maximale : la fin n'a pas été lue."
			),
			''
		);

	function contentRules() {
		const c = a.content;
		if (!c) return;
		const link = (l: Link) => ({
			header: null,
			text: L(
				`${l.text ? `“${l.text}” → ` : ''}${l.href}`,
				`${l.text ? `« ${l.text} » → ` : ''}${l.href}`
			).slice(0, 400)
		});
		const group = (
			id: string,
			severity: Severity,
			title: string,
			why: string,
			legit: string,
			list: Link[]
		) => {
			if (list.length)
				add(id, severity, 'Content', title, why, legit, ...list.slice(0, 5).map(link));
		};
		group(
			'link-text',
			'medium',
			L(
				'Link whose text shows a different address',
				'Lien dont le texte annonce une autre adresse'
			),
			L(
				'The text shows one domain, the click leads to another.',
				'Le texte montre un domaine, le clic mène à un autre.'
			),
			L('Click tracking by a sending platform.', "Suivi des clics par une plateforme d'envoi."),
			c.links.filter((l) => l.shown && l.host && orgDomain(l.shown) !== orgDomain(l.host))
		);
		group(
			'link-ip',
			'high',
			L('Link to an IP address', 'Lien vers une adresse IP'),
			L('A legitimate site uses a domain name.', 'Un site légitime utilise un nom de domaine.'),
			L('Internal device or service.', 'Équipement ou service interne.'),
			c.links.filter((l) => isIp(l.host))
		);
		group(
			'link-idn',
			'medium',
			L('Link to an internationalised domain', 'Lien vers un domaine internationalisé'),
			L(
				'Some characters imitate Latin letters.',
				'Certains caractères imitent des lettres latines.'
			),
			L('Legitimate domain with accented letters.', 'Domaine accentué légitime.'),
			c.links.filter((l) => /(^|\.)xn--/.test(l.host))
		);
		// Un nom voisin est fréquent parmi de nombreux liens : pour une marque, il faut un nom long.
		const imitates = (host: string) => {
			const like = resembles(orgDomain(host), targets);
			if (!like || like.kind === 'same' || own.has(like.target)) return like;
			return like.kind === 'near' && orgLabel(like.target).length >= 7 ? like : null;
		};
		const fakes = c.links.flatMap((l) => {
			const like = imitates(l.host) ?? imitates(l.targetHost);
			return like ? [{ l, like }] : [];
		});
		if (fakes.length)
			add(
				'link-lookalike',
				fakes.some((f) => f.like.kind === 'same') ? 'high' : 'medium',
				'Content',
				L(
					`Link to a domain resembling ${fakes[0]!.like.target}`,
					`Lien vers un domaine ressemblant à ${fakes[0]!.like.target}`
				),
				L(
					`The site imitates the name of ${fakes[0]!.like.target} (${fakes[0]!.like.who}): a classic for fake sign-in pages.`,
					`Le site imite le nom de ${fakes[0]!.like.target} (${fakes[0]!.like.who}) : un classique des fausses pages de connexion.`
				),
				L(
					'Secondary site genuinely owned by the same organisation.',
					'Site secondaire réellement détenu par la même organisation.'
				),
				...fakes.slice(0, 5).map((f) => link(f.l))
			);
		const encoded = c.links.filter((l) => l.encoded);
		if (encoded.length)
			add(
				'link-hidden',
				'info',
				'Content',
				L('Encoded address inside a link', 'Adresse encodée dans un lien'),
				L(
					'The link contains the address of another site, made unreadable by encoding.',
					"Le lien contient l'adresse d'un autre site, rendue illisible par un encodage."
				),
				L('Click tracking by a sending platform.', "Suivi des clics par une plateforme d'envoi."),
				...encoded.slice(0, 5).map((l) => ({
					header: null,
					text: `${l.host} → ${l.target}`.slice(0, 400)
				}))
			);
		const has = (k: string) => c.pressure.some((p) => p.kind === k);
		if ((has('money') || has('account')) && (has('urgency') || has('secrecy')))
			add(
				'text-pressure',
				has('money') && has('secrecy') ? 'medium' : 'low',
				'Content',
				has('money')
					? L('Payment requested under pressure', 'Demande de paiement sous pression')
					: L('Account to confirm under pressure', 'Compte à confirmer sous pression'),
				L(
					'Money or access, combined with urgency or secrecy: the usual levers of fraud. Confirm through a number already known, never the one in the message.',
					"De l'argent ou un accès, avec de l'urgence ou du secret : les ressorts habituels d'une fraude. Confirmer par un numéro déjà connu, jamais celui du message."
				),
				L('Genuine reminder or real deadline.', 'Vraie relance ou échéance réelle.'),
				...c.pressure.map((p) => ({ header: null, text: p.quote }))
			);
		group(
			'link-user',
			'high',
			L('Link containing a fake site name', 'Lien contenant un faux nom de site'),
			L(
				'Anything before “@” in a web address is ignored: only the domain after it counts.',
				'Ce qui précède « @ » dans une adresse web est ignoré : seul le domaine qui suit compte.'
			),
			'',
			c.links.filter((l) => l.userinfo)
		);
		group(
			'link-script',
			'high',
			L('Executable link', 'Lien exécutable'),
			L(
				'A javascript: or data: link runs or displays embedded content.',
				'Un lien javascript: ou data: exécute ou affiche un contenu embarqué.'
			),
			'',
			c.links.filter((l) => /^(javascript|data|vbscript):/i.test(l.href))
		);
		group(
			'link-hosting',
			'medium',
			L('Link to a page anyone can create', "Lien vers une page que n'importe qui peut créer"),
			L(
				'The page sits on a public hosting service. The well-known name in the address is that of the host, not of the author.',
				"La page est posée sur un hébergement public. Le nom connu dans l'adresse est celui de l'hébergeur, pas de l'auteur."
			),
			L('Small site, test page or shared file.', 'Petit site, page de test ou fichier partagé.'),
			c.links.filter((l) => HOSTING.test(l.host) && orgDomain(l.host) !== fromOrg)
		);
		const locked = c.protection.filter((p) => p.what === 'encrypted');
		const proton = route.hops.some((x) => /(^|\.)(protonmail|proton)\.(ch|me)$/i.test(x.by ?? ''))
			? h('x-pm-content-encryption')
			: undefined;
		if (locked.length && proton)
			add(
				'encrypted',
				'info',
				'Content',
				L('Content encrypted by Proton', 'Contenu chiffré par Proton'),
				(/^on-delivery$/i.test(proton.value)
					? L(
							'Proton encrypts every message from outside when it arrives. This is normal and says nothing about the sender.',
							"Proton chiffre à l'arrivée tout message venu de l'extérieur. C'est normal et ne dit rien de l'expéditeur."
						)
					: /^end-to-end$/i.test(proton.value)
						? L(
								'According to Proton, the message was already encrypted when it left the sender.',
								"D'après Proton, le message était déjà chiffré au départ de l'expéditeur."
							)
						: L('Proton keeps messages encrypted.', 'Proton garde les messages chiffrés.')) +
					L(
						' “View headers” gives this unreadable copy. To examine links and attachments, choose “Export” in the same Proton menu and open the .eml file here.',
						' « Voir les en-têtes » donne cette copie illisible. Pour examiner les liens et les pièces jointes, choisir « Exporter » dans le même menu de Proton et ouvrir ici le fichier .eml.'
					),
				'',
				ev(proton)
			);
		else if (locked.length)
			add(
				'encrypted',
				'info',
				'Content',
				L(`Encrypted content (${locked[0]!.format})`, `Contenu chiffré (${locked[0]!.format})`),
				L(
					'Its links and attachments cannot be examined here. Only the headers were read.',
					'Ses liens et ses pièces jointes ne peuvent pas être examinés ici. Seuls les en-têtes ont été lus.'
				),
				L('Confidential exchange.', 'Échange confidentiel.')
			);
		if (c.forms)
			add(
				'form',
				'high',
				'Content',
				L('Form inside the message', 'Formulaire dans le message'),
				L(
					'A message has no reason to ask for input on the spot.',
					"Un message n'a pas de raison de demander une saisie sur place."
				),
				L('Interactive survey.', 'Sondage interactif.')
			);
		const file = (list: Attachment[]) =>
			list.slice(0, 5).map((f) => ({ header: null, text: `${showHidden(f.name)} (${f.type})` }));
		const risky = c.attachments.filter((f) => f.risk === 'executable');
		if (risky.length)
			add(
				'file-exec',
				'high',
				'Content',
				L('Attachment that can run code', 'Pièce jointe pouvant exécuter du code'),
				L(
					'Programs, scripts, shortcuts, disk images and macro documents are the usual vectors.',
					'Programmes, scripts, raccourcis, images disque et documents à macros sont les vecteurs habituels.'
				),
				L('Exchange between technical teams.', 'Échange entre équipes techniques.'),
				...file(risky)
			);
		const html = c.attachments.filter((f) => f.risk === 'html');
		if (html.length)
			add(
				'file-html',
				'medium',
				'Content',
				L('Web page as an attachment', 'Page web en pièce jointe'),
				L(
					'Opened locally, it can display a fake sign-in page out of reach of the filters.',
					'Ouverte localement, elle peut afficher une fausse page de connexion hors de portée des filtres.'
				),
				L('Exported report, encrypted message.', 'Rapport exporté, message chiffré.'),
				...file(html)
			);
		const fake = c.attachments.filter((f) => f.disguised);
		if (fake.length)
			add(
				'file-disguise',
				'high',
				'Content',
				L('Misleading attachment name', 'Nom de pièce jointe trompeur'),
				L(
					'Double extension or invisible character: the apparent type is not the real one.',
					"Double extension ou caractère invisible : le type apparent n'est pas le type réel."
				),
				'',
				...file(fake)
			);
	}

	return out.sort((x, y) => SEVERITIES.indexOf(x.severity) - SEVERITIES.indexOf(y.severity));
}
