/** Champs `Received` : Postfix, Exim, Exchange, Gmail, Sendmail, qmail. */
import { parseDate, type MailDate } from './date';
import { isExternalIp, isIp, isIpv4, isIpv6, orgDomain, sameOperator } from './domain';
import type { Header } from './headers';

export type Encryption = 'encrypted' | 'cleartext' | 'internal' | 'unknown';

export interface Hop {
	/** 1 = premier serveur traversé. */
	n: number;
	header: Header;
	/** Nom annoncé par la machine émettrice (HELO/EHLO) : déclaratif. */
	helo: string | null;
	/** Nom trouvé par le serveur récepteur dans le DNS inverse. */
	rdns: string | null;
	/** Le serveur récepteur a noté l'absence de DNS inverse. */
	rdnsUnknown: boolean;
	ip: string | null;
	by: string | null;
	protocol: string | null;
	id: string | null;
	for: string | null;
	tls: string | null;
	cipher: string | null;
	encryption: Encryption;
	date: MailDate | null;
	/** Écart avec le saut précédent, en ms. Négatif = horloges décalées ou date forgée. */
	delay: number | null;
	/** Écrit par l'infrastructure du destinataire ; sinon simple déclaration. */
	trusted: boolean;
	/** Saut où un serveur extérieur a remis le message au destinataire. */
	edge: boolean;
}

interface Item {
	text: string;
	comment: boolean;
}

function tokenize(text: string): Item[] {
	const items: Item[] = [];
	let buf = '';
	let depth = 0;
	const push = (comment: boolean) => {
		if (buf.trim()) items.push({ text: buf.trim(), comment });
		buf = '';
	};
	for (const c of text) {
		if (c === '(') {
			if (depth === 0) push(false);
			else buf += c;
			depth++;
		} else if (c === ')' && depth > 0) {
			depth--;
			if (depth === 0) push(true);
			else buf += c;
		} else if (depth === 0 && /\s/.test(c)) push(false);
		else buf += c;
	}
	push(depth > 0);
	return items;
}

const KEYWORDS = new Set(['from', 'by', 'via', 'with', 'id', 'for']);

function clauses(items: Item[]): Map<string, Item[]> {
	const map = new Map<string, Item[]>();
	let current: Item[] | null = null;
	for (const it of items) {
		const k = it.text.toLowerCase();
		if (!it.comment && KEYWORDS.has(k) && !map.has(k)) map.set(k, (current = []));
		else current?.push(it);
	}
	return map;
}

/** Première adresse IP plausible d'un texte. */
export function findIp(text: string): string | null {
	for (const t of text.slice(0, 2000).split(/[\s[\]()<>,;="]+/)) {
		const s = t.replace(/^ipv6:/i, '').replace(/%.*$/, '');
		if (isIpv4(s) || isIpv6(s)) return s.toLowerCase();
		const withPort = /^(\d+\.\d+\.\d+\.\d+):\d+$/.exec(s);
		if (withPort && isIpv4(withPort[1]!)) return withPort[1]!;
	}
	return null;
}

const HOST = /^[a-z0-9_](?:[a-z0-9._-]*[a-z0-9_])?\.?$/i;
const cleanHost = (s: string) =>
	s
		.replace(/^\[|\]$/g, '')
		.replace(/\.$/, '')
		.toLowerCase();

export function parseReceived(header: Header): Omit<Hop, 'n' | 'delay' | 'trusted' | 'edge'> {
	const value = header.value.slice(0, 8000);
	let semi = value.lastIndexOf(';');
	let after = semi + 1;
	if (!parseDate(semi >= 0 ? value.slice(after) : '')) {
		// Sans point-virgule (SendGrid) : la date suit la dernière tabulation, ou termine la ligne.
		const tail =
			/\s((?:[A-Z][a-z]{2},? )?(?:\d{1,2} [A-Z][a-z]{2} \d{4}|\d{4}-\d{2}-\d{2}) \d{1,2}:\d{2}[^;]*)$/.exec(
				value
			);
		if (tail && parseDate(tail[1]!)) {
			semi = tail.index;
			after = semi + 1;
		}
	}
	const text = semi >= 0 ? value.slice(0, semi) : value;
	// Sendmail note un dépôt local par « (from compte@localhost) by … ».
	const map = clauses(tokenize(text.replace(/^\s*[([]\s*from\s+(\S+?)\)/i, 'from $1')));
	const from = map.get('from') ?? [];
	const by = map.get('by') ?? [];
	const withs = map.get('with') ?? [];
	const words = (l: Item[]) => l.filter((i) => !i.comment).map((i) => i.text);

	let helo = words(from)[0]?.replace(/^.*@(?=localhost$)/i, '') ?? null;
	let rdns: string | null = null;
	let rdnsUnknown = false;
	let ip: string | null = null;
	for (const { text: c } of from.filter((i) => i.comment)) {
		if (/^(using|version=|no client|envelope-|authenticated|verified|client )/i.test(c)) continue;
		const said = /(?:^|\s)(?:helo|ehlo)[= ]([^\s)]+)/i.exec(c);
		if (said) {
			// qmail et Exim : le HELO est dans le commentaire, le nom principal est le DNS inverse.
			if (helo && !isIp(cleanHost(helo))) {
				if (/^unknown$/i.test(helo)) rdnsUnknown = true;
				else rdns = cleanHost(helo);
			} else if (helo) ip ??= cleanHost(helo);
			helo = said[1]!;
		}
		ip ??= findIp(c);
		const name = c.split(/[\s[]/)[0]!.replace(/^.*@/, '');
		if (/^unknown$/i.test(name)) rdnsUnknown = true;
		else if (!said && !rdns && HOST.test(name) && name.includes('.') && !isIp(name))
			rdns = cleanHost(name);
	}
	if (helo) {
		helo = cleanHost(helo.replace(/^\[?ipv6:/i, ''));
		if (isIp(helo)) ip ??= helo;
	}

	const protoWords = words(withs);
	const protocol =
		protoWords[0]?.toLowerCase() === 'microsoft'
			? 'Microsoft SMTP'
			: (protoWords[0]?.replace(/,$/, '') ?? null);
	const tlsMatch = /\b(TLS|SSL)[ _v]*(\d)(?:[._](\d))?/i.exec(text);
	const tls = tlsMatch
		? `${tlsMatch[1]!.toUpperCase()} ${tlsMatch[2]}.${tlsMatch[3] ?? '0'}`
		: null;
	const cipher = /\b(?:cipher[= ]|tls )\(?([A-Z0-9][A-Za-z0-9_-]{5,60})/.exec(text)?.[1] ?? null;
	let encryption: Encryption = 'unknown';
	if (
		tls ||
		(/^(utf8)?e?smtpsa?$/i.test(protocol ?? '') && /smtps/i.test(protocol!)) ||
		/^https/i.test(protocol ?? '')
	)
		encryption = 'encrypted';
	else if (
		!from.length ||
		/^(lmtp|local|mapi|http)/i.test(protocol ?? '') ||
		(ip && !isExternalIp(ip))
	)
		encryption = 'internal';
	else if (/^(utf8)?e?smtpa?$/i.test(protocol ?? '')) encryption = 'cleartext';

	const byHost = words(by)[0];
	return {
		header,
		helo,
		rdns,
		rdnsUnknown: rdnsUnknown && !rdns,
		ip,
		by: byHost ? cleanHost(byHost) : null,
		protocol,
		id: words(map.get('id') ?? [])[0] ?? null,
		for: words(map.get('for') ?? [])[0]?.replace(/[<>]/g, '') ?? null,
		tls,
		cipher,
		encryption,
		date: parseDate(semi >= 0 ? value.slice(after) : '')
	};
}

export interface Route {
	/** Du premier serveur traversé au dernier. */
	hops: Hop[];
	total: number | null;
	/** Domaine de l'infrastructure de réception, déduit ou fourni. */
	receiver: string;
	edge: Hop | null;
	/**
	 * Rang de l'en-tête à partir duquel tout a pu être écrit par l'expéditeur.
	 * Infinity si la limite n'est pas déterminable.
	 */
	boundary: number;
}

/**
 * Reconstruit le trajet et la limite de confiance. On part du haut : tant que l'infrastructure du
 * destinataire se parle à elle-même, ses champs sont fiables. Le premier saut venu de l'extérieur
 * est le dernier qu'elle a écrit ; tout ce qui est dessous est fourni par l'émetteur.
 */
export function buildRoute(headers: Header[], trustedDomains: string[] = []): Route {
	const parsed = headers.filter((h) => h.key === 'received').map(parseReceived);
	const receiver = parsed.map((h) => orgDomain(h.by)).find(Boolean) ?? '';
	const own = new Set(
		[
			...sameOperator(receiver),
			...trustedDomains.map((d) => orgDomain(d) || d.toLowerCase())
		].filter(Boolean)
	);

	const top: Hop[] = parsed.map((h) => ({ ...h, n: 0, delay: null, trusted: false, edge: false }));
	let edge: Hop | null = null;
	for (const hop of top) {
		const by = orgDomain(hop.by);
		if (by && !own.has(by)) break;
		hop.trusted = true;
		// Le DNS inverse est constaté par le récepteur ; le HELO n'est que déclaré par l'émetteur.
		const source = orgDomain(
			hop.rdns ?? (hop.ip && isExternalIp(hop.ip) && !hop.rdnsUnknown ? hop.helo : '')
		);
		const external = hop.ip !== null && isExternalIp(hop.ip) && !own.has(source);
		if (external || (hop.helo && !hop.ip && orgDomain(hop.helo) && !own.has(orgDomain(hop.helo)))) {
			hop.edge = true;
			edge = hop;
			break;
		}
	}
	const next = edge ? top[top.indexOf(edge) + 1] : undefined;
	const boundary = edge ? (next?.header.index ?? Infinity) : Infinity;

	const hops = top.reverse();
	let previous: number | null = null;
	hops.forEach((h, i) => {
		h.n = i + 1;
		if (h.date) {
			if (previous !== null) h.delay = h.date.epoch - previous;
			previous = h.date.epoch;
		}
	});
	const dates = hops.flatMap((h) => (h.date ? [h.date.epoch] : []));
	const total = dates.length > 1 ? dates.at(-1)! - dates[0]! : null;
	return { hops, total, receiver, edge, boundary };
}
