/** Assemble la lecture complète d'un message. Fonction pure, sans réseau ni DOM. */
import { L } from '#lib/i18n.svelte.ts';
import { parseAddresses, type Address } from './address';
import {
	parseArc,
	parseAuthResults,
	parseDkim,
	parseReceivedSpf,
	type ArcSet,
	type AuthResults,
	type DkimSignature,
	type ReceivedSpf
} from './authres';
import { parseDate, type MailDate } from './date';
import { alignment, orgDomain, sameOperator, type Alignment } from './domain';
import { all, first, parseMessage, type Header, type Message } from './headers';
import { parseForefront, type MsField } from './microsoft';
import { readContent, type Content } from './content';
import { buildRoute, findIp, type Route } from './received';
import { runRules, SEVERITIES, type Finding, type Severity } from './rules';

export interface Options {
	/** Domaines de serveurs que l'utilisateur sait être les siens. */
	trusted?: string[];
	/** Domaines à surveiller : un sosie de l'un d'eux est signalé. */
	watched?: string[];
	now?: number;
}

export interface AuthLine {
	result: string;
	domain: string;
	align: Alignment;
	detail: string;
}
export type Trust = 'trusted' | 'unconfirmed' | 'none';

export interface Auth {
	trust: Trust;
	server: string;
	retained: AuthResults[];
	/** Résultats qu'un expéditeur a pu écrire lui-même. */
	unverifiable: AuthResults[];
	receivedSpf: ReceivedSpf | null;
	spf: (AuthLine & { ip: string }) | null;
	dkim: (AuthLine & { selector: string })[];
	dmarc: { result: string; policy: string; action: string } | null;
	/** DMARC déduit des résultats SPF et DKIM lus et de leur alignement. */
	computed: 'pass' | 'fail' | 'unknown';
	compauth: { result: string; reason: string } | null;
	signatures: DkimSignature[];
	arc: ArcSet[];
	/** Rang du premier champ que l'émetteur a pu écrire ; Infinity si inconnu. */
	boundary: number;
}

export interface Analysis {
	message: Message;
	from: Address[];
	sender: Address[];
	replyTo: Address[];
	returnPath: Address | null;
	to: Address[];
	cc: Address[];
	subject: string;
	date: MailDate | null;
	messageId: string;
	fromDomain: string;
	route: Route;
	/** IP qui a remis le message à l'infrastructure du destinataire. */
	sourceIp: string | null;
	auth: Auth;
	microsoft: MsField[];
	/** Liens et pièces jointes, si le corps est fourni. */
	content: Content | null;
	isList: boolean;
	findings: Finding[];
	verdict: Verdict;
}
export interface Verdict {
	level: Severity | 'unverifiable' | 'none';
	title: string;
	text: string;
}

function readAuth(
	message: Message,
	route: Route,
	fromDomain: string,
	returnPath: Address | null,
	trusted: string[]
): Auth {
	const results = message.headers
		.filter((h) => h.key === 'authentication-results')
		.map((h) => parseAuthResults(h));
	const own = new Set(
		[
			...sameOperator(route.receiver),
			...trusted.map((t) => orgDomain(t) || t.toLowerCase())
		].filter(Boolean)
	);
	const known = (r: AuthResults) => !r.server || own.has(orgDomain(r.server)) || own.has(r.server);
	// Au-dessus du Received d'entrée, seul le destinataire a pu écrire. Entre ce Received et le
	// suivant, Gmail et Exim notent aussi leurs résultats, mais l'émetteur peut y glisser les siens :
	// cette zone ne sert que si rien n'existe au-dessus, et n'est crue sans réserve que pour Google.
	const edge = route.edge?.header.index ?? Infinity;
	const above = results.filter((r) => r.header.index < edge);
	const inZone = above.length ? above : results.filter((r) => r.header.index < route.boundary);
	const pick = inZone.find(known) ?? inZone[0];
	const ambiguous = !above.length && route.receiver !== 'google.com';
	// Certains filtres écrivent un champ par méthode : on réunit ceux du même serveur.
	const retained = pick ? inZone.filter((r) => r.server === pick.server) : [];
	const trust: Trust = !pick
		? 'none'
		: known(pick) && route.receiver && !ambiguous
			? 'trusted'
			: 'unconfirmed';

	const methods = retained.flatMap((r) => r.methods);
	const spfM = methods.find((m) => m.method === 'spf');
	const spfHeaders = all(message, 'received-spf').filter((h) => h.index < route.boundary);
	const rsHeader = spfHeaders.find((h) => h.index < edge) ?? spfHeaders[0];
	const rs = rsHeader ? parseReceivedSpf(rsHeader) : null;
	const domainOf = (s = '') =>
		(s.includes('@') ? s.slice(s.lastIndexOf('@') + 1) : s).toLowerCase().replace(/[>.]+$/, '');

	let spf: Auth['spf'] = null;
	if (spfM || rs?.result) {
		const domain =
			domainOf(
				spfM?.props['smtp.mailfrom'] ?? spfM?.props['smtp.mail'] ?? rs?.props['envelope-from']
			) ||
			returnPath?.domain ||
			domainOf(spfM?.props['smtp.helo'] ?? rs?.props.helo);
		const detail = spfM
			? [spfM.reason, spfM.comment].filter(Boolean).join(' ; ')
			: (rs?.comment ?? '');
		spf = {
			result: spfM?.result ?? rs!.result,
			domain,
			align: alignment(domain, fromDomain),
			detail,
			ip: findIp(detail) ?? rs?.props['client-ip'] ?? route.edge?.ip ?? ''
		};
	}
	const dkim = methods
		.filter((m) => m.method === 'dkim')
		.map((m) => {
			const domain = domainOf(m.props['header.d'] ?? m.props['header.i']);
			return {
				result: m.result,
				domain,
				align: alignment(domain, fromDomain),
				detail: [m.reason, m.comment].filter(Boolean).join(' ; '),
				selector: m.props['header.s'] ?? ''
			};
		});
	const dm = methods.find((m) => m.method === 'dmarc');
	const comp = methods.find((m) => m.method === 'compauth');
	const aligned = (l: AuthLine) => l.result === 'pass' && l.align !== 'none';
	const computed =
		!spf && !dkim.length
			? 'unknown'
			: (spf && aligned(spf)) || dkim.some(aligned)
				? 'pass'
				: 'fail';
	return {
		trust,
		server: pick?.server ?? '',
		retained,
		unverifiable: results.filter((r) => !retained.includes(r)),
		receivedSpf: rs,
		spf,
		dkim,
		dmarc: dm
			? {
					result: dm.result,
					policy: (
						dm.props['policy.published-domain-policy'] ??
						/\bp=(\w+)/i.exec(dm.comment)?.[1] ??
						''
					).toLowerCase(),
					action: (dm.props.action ?? /\bdis=(\w+)/i.exec(dm.comment)?.[1] ?? '').toLowerCase()
				}
			: null,
		computed,
		compauth: comp ? { result: comp.result, reason: comp.props.reason ?? comp.reason } : null,
		signatures: all(message, 'dkim-signature').map(parseDkim),
		arc: parseArc(message.headers),
		boundary: route.edge
			? Math.max(edge, rs?.header.index ?? 0, ...retained.map((r) => r.header.index)) + 1
			: Infinity
	};
}

function conclude(findings: Finding[], auth: Auth): Verdict {
	const worst = SEVERITIES.find((s) => findings.some((f) => f.severity === s));
	if (worst === 'critical')
		return {
			level: 'critical',
			title: L('Strong signs of spoofing', "Signes forts d'usurpation"),
			text: L(
				'Do not reply or follow the links. Confirm through another channel.',
				'Ne pas répondre ni suivre les liens. Faire confirmer par un autre canal.'
			)
		};
	if (worst === 'high')
		return {
			level: 'high',
			title: L('Suspicious message', 'Message suspect'),
			text: L(
				'At least one serious sign. Check the sender through another channel before acting.',
				"Au moins un signe sérieux. Vérifier l'expéditeur par un autre canal avant d'agir."
			)
		};
	if (auth.computed === 'unknown' && !auth.dmarc)
		return {
			level: 'unverifiable',
			title: L('Sender cannot be verified', 'Expéditeur non vérifiable'),
			text: L(
				'The headers contain no usable SPF, DKIM or DMARC result: nothing proves or disproves the sender.',
				"Les en-têtes ne contiennent aucun résultat SPF, DKIM ou DMARC exploitable : rien ne prouve ni ne dément l'expéditeur."
			)
		};
	if (worst === 'medium')
		return {
			level: 'medium',
			title: L('Points to check', 'Points à vérifier'),
			text: L(
				'Unusual discrepancies, often explainable. Read each point before concluding.',
				'Des écarts inhabituels, souvent explicables. Lire chaque point avant de conclure.'
			)
		};
	return {
		level: 'none',
		title: L('No notable sign in the headers', 'Aucun signe notable dans les en-têtes'),
		text: L(
			'This does not prove the message is harmless: a compromised account or a domain bought by a fraudster passes all these checks.',
			"Ce n'est pas une preuve d'innocuité : un compte compromis ou un domaine acheté par un fraudeur passe tous ces contrôles."
		)
	};
}

export function analyze(input: string | Uint8Array, options: Options = {}): Analysis {
	const message = parseMessage(input);
	const addresses = (name: string) =>
		all(message, name).flatMap((h: Header) => parseAddresses(h.value));
	const trusted = options.trusted ?? [];
	const from = addresses('from');
	const returnPath = addresses('return-path')[0] ?? null;
	const fromDomain = from[0]?.domain ?? '';
	const route = buildRoute(message.headers, trusted);
	const auth = readAuth(message, route, fromDomain, returnPath, trusted);
	const ff = first(message, 'x-forefront-antispam-report');
	const microsoft = ff ? parseForefront(ff) : [];
	const dateHeader = first(message, 'date');
	const base = {
		message,
		from,
		sender: addresses('sender'),
		replyTo: addresses('reply-to'),
		returnPath,
		to: addresses('to'),
		cc: addresses('cc'),
		subject: first(message, 'subject')?.decoded ?? '',
		date: dateHeader ? parseDate(dateHeader.value) : null,
		messageId: first(message, 'message-id')?.value ?? '',
		fromDomain,
		route,
		sourceIp: route.edge?.ip ?? (auth.spf?.ip || null),
		auth,
		microsoft,
		content: readContent(message),
		isList: message.headers.some((h) => h.key === 'list-id' || h.key === 'list-post')
	};
	const findings = runRules(base, options.watched ?? [], options.now ?? Date.now());
	return { ...base, findings, verdict: conclude(findings, auth) };
}
