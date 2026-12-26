/** Résultats d'authentification lus dans les en-têtes, signatures DKIM et chaîne ARC. */
import { splitTop, stripComments } from './address';
import type { Header } from './headers';

export interface AuthMethod {
	method: string;
	result: string;
	reason: string;
	comment: string;
	props: Record<string, string>;
}
export interface AuthResults {
	header: Header;
	/** Serveur qui se déclare auteur du résultat ; vide chez Microsoft 365. */
	server: string;
	methods: AuthMethod[];
}

const unq = (s: string) => s.replace(/^"([\s\S]*)"$/, '$1');

export function parseAuthResults(header: Header, value = header.value): AuthResults {
	const segments = splitTop(value.slice(0, 8000), ';');
	let server = '';
	const methods: AuthMethod[] = [];
	segments.forEach((seg, i) => {
		const { text, comments } = stripComments(seg);
		const t = text.trim();
		if (!t) return;
		if (i === 0 && !/^[a-z0-9_-]+(?:\/\d+)?\s*=/i.test(t)) {
			server = t.split(/\s+/)[0]!.toLowerCase();
			return;
		}
		if (/^none$/i.test(t)) return;
		const pairs = [...t.matchAll(/([a-z0-9_.-]+)(?:\/\d+)?\s*=\s*("[^"]*"|[^\s;]*)/gi)];
		const head = pairs.shift();
		if (!head) return;
		const props: Record<string, string> = {};
		for (const p of pairs) props[p[1]!.toLowerCase()] ??= unq(p[2]!);
		const { reason = '', ...rest } = props;
		methods.push({
			method: head[1]!.toLowerCase(),
			result: unq(head[2]!).toLowerCase(),
			reason,
			comment: comments.join(' ; '),
			props: rest
		});
	});
	return { header, server, methods };
}

export interface ReceivedSpf {
	header: Header;
	result: string;
	comment: string;
	props: Record<string, string>;
}
export function parseReceivedSpf(header: Header): ReceivedSpf {
	const { text, comments } = stripComments(header.value.slice(0, 5000));
	const props: Record<string, string> = {};
	for (const p of text.matchAll(/([a-z-]+)=("[^"]*"|[^\s;]+)/gi))
		props[p[1]!.toLowerCase()] ??= unq(p[2]!);
	return {
		header,
		result: (/^[a-z]+/i.exec(text.trim())?.[0] ?? '').toLowerCase(),
		comment: comments.join(' ; '),
		props
	};
}

/** Liste « tag=valeur; » de DKIM, ARC, DMARC (RFC 6376 §3.2). */
export function parseTags(value: string): Record<string, string> {
	const tags: Record<string, string> = {};
	for (const part of value.split(';')) {
		const eq = part.indexOf('=');
		if (eq > 0) tags[part.slice(0, eq).trim().toLowerCase()] ??= part.slice(eq + 1).trim();
	}
	return tags;
}

export interface DkimSignature {
	header: Header;
	tags: Record<string, string>;
	domain: string;
	selector: string;
	algorithm: string;
	signedHeaders: string[];
	signedAt: number | null;
	expiresAt: number | null;
}
export function parseDkim(header: Header): DkimSignature {
	const tags = parseTags(header.value);
	const time = (s?: string) => (s && /^\d{1,12}$/.test(s) ? Number(s) * 1000 : null);
	return {
		header,
		tags,
		domain: (tags.d ?? '').toLowerCase(),
		selector: tags.s ?? '',
		algorithm: (tags.a ?? '').toLowerCase(),
		signedHeaders: (tags.h ?? '')
			.split(':')
			.map((s) => s.trim().toLowerCase())
			.filter(Boolean),
		signedAt: time(tags.t),
		expiresAt: time(tags.x)
	};
}

export interface ArcSet {
	i: number;
	domain: string;
	cv: string;
	results: AuthResults | null;
}
export function parseArc(headers: Header[]): ArcSet[] {
	const sets = new Map<number, ArcSet>();
	for (const h of headers) {
		if (!['arc-seal', 'arc-authentication-results'].includes(h.key)) continue;
		const i = Number(/(?:^|;)\s*i\s*=\s*(\d{1,3})/.exec(h.value)?.[1] ?? 0);
		if (!i) continue;
		const set = sets.get(i) ?? { i, domain: '', cv: '', results: null };
		if (h.key === 'arc-seal') {
			const t = parseTags(h.value);
			set.domain = (t.d ?? '').toLowerCase();
			set.cv = (t.cv ?? '').toLowerCase();
		} else set.results = parseAuthResults(h, h.value.replace(/^\s*i\s*=\s*\d+\s*;/, ''));
		sets.set(i, set);
	}
	return [...sets.values()].sort((a, b) => a.i - b.i);
}
