/** Lecture brute d'un message : dépliage des lignes, ordre et doublons conservés. */
import { intake } from './intake';
import { decodeWords } from './rfc2047';

export interface Header {
	/** Rang dans le message, 0 = tout en haut. */
	index: number;
	name: string;
	/** Nom en minuscules, pour les recherches. */
	key: string;
	/** Texte d'origine, plis compris, sans la fin de ligne finale. */
	raw: string;
	/** Valeur dépliée, non décodée. */
	value: string;
	/** Valeur dépliée, mots encodés RFC 2047 décodés. */
	decoded: string;
}

export interface Message {
	headers: Header[];
	/** Lignes de l'en-tête qui ne sont ni un champ ni une continuation. */
	junk: string[];
	/** Corps en octets exacts, seulement si la source en contenait un. */
	body: Uint8Array | null;
	/** Vrai si les octets sont ceux d'un fichier : seul cas où DKIM est recalculable avec certitude. */
	exact: boolean;
	truncated: boolean;
	/** Adaptations faites sur un texte collé. */
	notes: string[];
}

const MAX_HEADER_CHARS = 1_000_000;
const MAX_HEADERS = 2000;
const FIELD = /^([!-9;-~]+)[ \t]*:(.*)$/;

const ARMOR = '-----BEGIN PGP ';
/** Bloc PGP en début de ligne : Proton le colle après les en-têtes, séparé par « \n\r ». */
const isArmor = (bytes: Uint8Array, start: number) => {
	const at = bytes[start] === 13 ? start + 1 : start;
	return [...ARMOR].every((c, i) => bytes[at + i] === c.charCodeAt(0));
};

/** Fin de la section d'en-têtes : position du premier octet du corps, ou -1. */
function bodyOffset(bytes: Uint8Array): number {
	let start = 0;
	let seen = false;
	for (let i = 0; i <= bytes.length; i++) {
		if (i < bytes.length && bytes[i] !== 10) continue;
		let end = i;
		if (end > start && bytes[end - 1] === 13) end--;
		if (end === start) {
			if (seen && i < bytes.length) return i + 1;
		} else if (seen && isArmor(bytes, start)) return start;
		else seen = true;
		start = i + 1;
	}
	return -1;
}

/** Des accents non encodés, hors UTF-8 : chaque ligne est lue dans le jeu annoncé, sinon Windows-1252. */
function decodeHead(bytes: Uint8Array): string {
	const text = new TextDecoder('utf-8').decode(bytes);
	if (!text.includes('\uFFFD')) return text;
	const strict = new TextDecoder('utf-8', { fatal: true });
	let legacy = new TextDecoder('windows-1252');
	try {
		const said = /charset\s*=\s*"?([\w-]+)|=\?([\w-]+)\?[bq]\?/i.exec(text);
		const name = (said?.[1] ?? said?.[2] ?? '').toLowerCase();
		if (name && !/^(utf-?8|us-ascii)$/.test(name)) legacy = new TextDecoder(name);
	} catch {
		/* jeu de caractères inconnu */
	}
	const out: string[] = [];
	for (let start = 0; start < bytes.length;) {
		const nl = bytes.indexOf(10, start);
		const end = nl < 0 ? bytes.length : nl + 1;
		const line = bytes.subarray(start, end);
		try {
			out.push(strict.decode(line));
		} catch {
			out.push(legacy.decode(line));
		}
		start = end;
	}
	return out.join('');
}

export function parseMessage(input: string | Uint8Array): Message {
	const exact = typeof input !== 'string';
	const pasted = exact ? null : intake(input);
	const bytes = exact ? input : new TextEncoder().encode(pasted!.text);
	const offset = bodyOffset(bytes);
	const headEnd = offset < 0 ? bytes.length : offset;
	let head = decodeHead(bytes.subarray(0, headEnd));
	const truncated = head.length > MAX_HEADER_CHARS;
	if (truncated) head = head.slice(0, MAX_HEADER_CHARS);

	const lines = head.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
	const headers: Header[] = [];
	const junk: string[] = [];
	let current: { name: string; lines: string[] } | null = null;

	const flush = () => {
		if (!current || headers.length >= MAX_HEADERS) return;
		const raw = current.lines.join('\r\n');
		const value = raw
			.slice(raw.indexOf(':') + 1)
			.replace(/\r\n(?=[ \t])/g, '')
			.trim();
		headers.push({
			index: headers.length,
			name: current.name,
			key: current.name.toLowerCase(),
			raw,
			value,
			decoded: decodeWords(value)
		});
	};

	for (const line of lines) {
		if (line === '') continue;
		if ((line[0] === ' ' || line[0] === '\t') && current) {
			current.lines.push(line);
			continue;
		}
		const m = FIELD.exec(line.trimStart());
		if (m) {
			flush();
			current = { name: m[1]!, lines: [line.trimStart()] };
		} else if (!/^>?From /.test(line) && line.trim() !== '') {
			junk.push(line.slice(0, 200));
		}
	}
	flush();

	const body = offset >= 0 && offset < bytes.length ? bytes.subarray(offset) : null;
	return {
		headers,
		junk,
		body,
		exact,
		truncated: truncated || headers.length >= MAX_HEADERS,
		notes: pasted?.notes ?? []
	};
}

export const all = (m: Message, name: string) =>
	m.headers.filter((h) => h.key === name.toLowerCase());
export const first = (m: Message, name: string) =>
	m.headers.find((h) => h.key === name.toLowerCase());
