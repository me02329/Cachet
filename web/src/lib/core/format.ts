/**
 * Mise en forme d'un champ pour la lecture : une idée par ligne, éléments utiles distingués.
 * Aucun caractère significatif n'est retiré, seuls les blancs et les retours changent.
 */
import type { Header } from './headers';
import { isIp } from './domain';

export type TokenKind = 'text' | 'key' | 'domain' | 'ip' | 'good' | 'bad' | 'warn' | 'dim' | 'blob';
export interface Token {
	text: string;
	kind: TokenKind;
}
export type Line = Token[];

const RESULT: Record<string, TokenKind> = {
	pass: 'good',
	bestguesspass: 'good',
	softpass: 'good',
	fail: 'bad',
	permerror: 'bad',
	reject: 'bad',
	softfail: 'warn',
	temperror: 'warn',
	none: 'dim',
	neutral: 'dim'
};
const METHOD = /^(spf|dkim|dmarc|arc|compauth|dkim-adsp|bimi|iprev|auth|cv)$/i;

/** Repère adresses IP et domaines dans un texte libre. */
function inline(text: string, base: TokenKind = 'text'): Token[] {
	const out: Token[] = [];
	const push = (t: string, kind: TokenKind) => {
		if (!t) return;
		const last = out.at(-1);
		if (last?.kind === kind) last.text += t;
		else out.push({ text: t, kind });
	};
	const words = text.split(/([\s<>()[\]",;=]+)/);
	for (const [i, word] of words.entries()) {
		// « nom= » : une clé, même si elle ressemble à un domaine (smtp.mailfrom=).
		if (/^[a-z][\w.-]*$/i.test(word) && words[i + 1]?.startsWith('=')) push(word, 'key');
		else if (isIp(word.replace(/^ipv6:/i, ''))) push(word, 'ip');
		else {
			const at = word.lastIndexOf('@');
			const host = at >= 0 ? word.slice(at + 1) : word;
			if (
				word.length < 300 &&
				/^(?:[\p{L}\d_-]+\.)+\p{L}[\p{L}\d-]{1,24}\.?$/u.test(host) &&
				// Une extension à casse mêlée est un code, pas un domaine.
				!/\.\p{L}*\p{Ll}\p{Lu}[\p{L}\d-]*\.?$/u.test(host) &&
				(at >= 0 || base === 'text')
			) {
				push(word.slice(0, word.length - host.length), base);
				push(host, 'domain');
			} else push(word, base);
		}
	}
	return out;
}

/** Découpe hors parenthèses et guillemets, en gardant le séparateur à la fin du morceau. */
function segments(
	text: string,
	breakBefore: (rest: string, i: number) => boolean,
	after = ''
): string[] {
	const out: string[] = [];
	let start = 0;
	let depth = 0;
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i]!;
		if (c === '"') quoted = !quoted;
		if (quoted) continue;
		if (c === '(') depth++;
		else if (c === ')' && depth) depth--;
		else if (!depth) {
			if (after && c === after) {
				out.push(text.slice(start, i + 1));
				start = i + 1;
			} else if (i > start && /\s/.test(text[i - 1]!) && breakBefore(text.slice(i, i + 6), i)) {
				out.push(text.slice(start, i));
				start = i;
			}
		}
	}
	out.push(text.slice(start));
	return out.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Réunit les morceaux courts et voisins, pour que le champ tienne sous les yeux. */
function pack(lines: Line[], can: (previous: Line, next: Line) => boolean): Line[] {
	const out: Line[] = [];
	for (const line of lines) {
		const last = out.at(-1);
		if (last && can(last, line)) last.push({ text: ' ', kind: 'text' }, ...line);
		else out.push([...line]);
	}
	return out;
}
const width = (l: Line) => l.reduce((n, t) => n + t.text.length, 0);

const received = (value: string): Line[] =>
	pack(
		segments(value, (r) => /^(from|by|via|with|id|for)\s/i.test(r), ';').map((s): Line => {
			const m = /^(from|by|via|with|id|for)\s+([\s\S]*)$/i.exec(s);
			return m ? [{ text: `${m[1]} `, kind: 'key' }, ...inline(m[2]!)] : inline(s);
		}),
		(previous, next) =>
			/^(id|for|via) $/i.test(next[0]?.text ?? '') &&
			!/^(from|by) $/i.test(previous[0]?.text ?? '') &&
			width(previous) + width(next) < 90
	);

const results = (value: string): Line[] =>
	segments(value, () => false, ';').map((s) => {
		const m = /^([\w-]+)(\/\d+)?(\s*=\s*)([\w]+)([\s\S]*)$/.exec(s);
		if (!m || !METHOD.test(m[1]!)) return inline(s);
		return [
			{ text: `${m[1]}${m[2] ?? ''}${m[3]}`, kind: 'key' },
			{ text: m[4]!, kind: RESULT[m[4]!.toLowerCase()] ?? 'text' },
			...inline(m[5]!)
		];
	});

const tags = (value: string): Line[] =>
	pack(
		segments(value, () => false, ';').map((s): Line => {
			const eq = s.indexOf('=');
			if (eq < 0) return inline(s);
			const name = s.slice(0, eq).trim().toLowerCase();
			const rest = s.slice(eq + 1);
			return [
				{ text: `${s.slice(0, eq)}=`, kind: 'key' },
				...(['b', 'bh'].includes(name) ? [{ text: rest, kind: 'blob' } as Token] : inline(rest))
			];
		}),
		(previous, next) =>
			width(previous) + width(next) < 72 && !/^\s*(h|b|bh)=$/i.test(next[0]?.text ?? '')
	);

/** « CLE:valeur;CLE:valeur » de Microsoft. */
const pairs = (value: string): Line[] =>
	pack(
		segments(value, () => false, ';').map((s): Line => {
			const cut = s.indexOf(':');
			return cut < 0
				? inline(s)
				: [{ text: s.slice(0, cut + 1), kind: 'key' }, ...inline(s.slice(cut + 1))];
		}),
		(previous, next) => width(previous) + width(next) < 72
	);

export function formatHeader(h: Header): Line[] {
	const v = h.decoded.slice(0, 20_000);
	if (h.key === 'received' || h.key === 'x-received') return received(v);
	if (/authentication-results$/.test(h.key)) return results(v);
	if (
		/^(dkim-signature|x-google-dkim-signature|arc-seal|arc-message-signature|domainkey-signature)$/.test(
			h.key
		)
	)
		return tags(v);
	if (/^x-(forefront-antispam-report|microsoft-antispam)$/.test(h.key)) return pairs(v);
	if (h.key === 'received-spf') {
		const m = /^(\w+)([\s\S]*)$/.exec(v.replace(/\s+/g, ' '));
		if (m)
			return [[{ text: m[1]!, kind: RESULT[m[1]!.toLowerCase()] ?? 'text' }, ...inline(m[2]!)]];
	}
	const flat = v.replace(/\s+/g, ' ');
	if (/^[A-Za-z0-9+/=_|:.-]{80,}$/.test(flat.replace(/\s/g, '')))
		return [[{ text: flat, kind: 'blob' }]];
	return [inline(flat)];
}

export const READING_GROUPS = [
	'Message',
	'Authentication',
	'Route',
	'Other fields',
	'Technical fields'
] as const;
export type ReadingGroup = (typeof READING_GROUPS)[number];
const MESSAGE = [
	'from',
	'sender',
	'reply-to',
	'return-path',
	'to',
	'cc',
	'bcc',
	'subject',
	'date',
	'message-id',
	'in-reply-to',
	'references'
];

/** Jargon de plateforme et sceaux : nombreux, longs, rarement lus à l'œil. */
const TECHNICAL =
	/^(arc-|x-ms-|x-microsoft-|x-eop|x-exchange-|x-gm-|x-google-|x-received$|x-incoming|x-originatororg$)/;
/** Exceptions : les verdicts de filtrage restent visibles. */
const VERDICT =
	/^(x-microsoft-antispam|x-ms-exchange-organization-(scl|authas|authsource)|x-ms-exchange-authentication-results)$/;

/** Regroupe pour la lecture : l'essentiel d'abord, les champs techniques à la fin. */
export function readingOrder(
	headers: Header[],
	flagged: (h: Header) => boolean = () => false
): { group: ReadingGroup; headers: Header[] }[] {
	const where = (h: Header): ReadingGroup => {
		if (MESSAGE.includes(h.key)) return 'Message';
		if (/^(authentication-results|received-spf|dkim-signature)$/.test(h.key))
			return 'Authentication';
		if (h.key === 'received') return 'Route';
		const technical = TECHNICAL.test(h.key) && !VERDICT.test(h.key);
		return technical && !flagged(h) ? 'Technical fields' : 'Other fields';
	};
	return READING_GROUPS.map((group) => {
		const list = headers.filter((h) => where(h) === group);
		if (group === 'Message')
			list.sort((a, b) => MESSAGE.indexOf(a.key) - MESSAGE.indexOf(b.key) || a.index - b.index);
		return { group, headers: list };
	}).filter((g) => g.headers.length);
}
