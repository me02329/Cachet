/** Corps du message : liens et pièces jointes. Rien n'est affiché ni exécuté, seulement lu. */
import { L } from '#lib/i18n.svelte.ts';
import { isIp, orgDomain } from './domain';
import { parseMessage, type Header, type Message } from './headers';
import { hiddenUrl } from './hidden';
import { readPressure, type Signal } from './pressure';
import { findPgp, isLocked, smimeOf, type Protection } from './protection';
import { decodeWords } from './rfc2047';

export interface Link {
	href: string;
	host: string;
	/** Texte cliquable, sans balises. */
	text: string;
	/** Domaine annoncé par ce texte, s'il ressemble à une adresse. */
	shown: string;
	/** Partie « nom@ » placée avant le domaine. */
	userinfo: boolean;
	/** Autre site dont l'adresse est cachée dans celle-ci ; vide sinon. */
	target: string;
	targetHost: string;
	/** Cette adresse était encodée, pas seulement passée en paramètre. */
	encoded: boolean;
}
export interface Attachment {
	name: string;
	type: string;
	bytes: Uint8Array;
	risk: 'executable' | 'html' | 'archive' | '';
	/** Courriel joint à celui-ci : il s'analyse à part. */
	message: boolean;
	/** Double extension ou caractère invisible dans le nom. */
	disguised: boolean;
}
export interface Content {
	links: Link[];
	attachments: Attachment[];
	forms: boolean;
	/** Sites d'où des images seraient chargées à l'ouverture. */
	remoteImages: string[];
	/** Argent, compte, urgence, secret : au plus un passage de chaque. */
	pressure: Signal[];
	/** Signature ou chiffrement PGP et S/MIME. */
	protection: Protection[];
}

const EXEC =
	/\.(exe|scr|com|pif|bat|cmd|ps1|vbs?|vbe|jse?|wsf|wsh|hta|lnk|url|iso|img|vhdx?|msi|msix|appx|jar|cpl|dll|reg|chm|xll|one|docm|dotm|xlsm|xltm|xlam|pptm|ppam|library-ms|search-ms)$/i;
const ARCHIVE = /\.(zip|rar|7z|gz|tar|cab|ace|arj|z)$/i;
const FAKE = /\.(pdf|docx?|xlsx?|pptx?|txt|jpe?g|png|gif|csv)\s*\.[a-z0-9-]{2,10}$/i;
const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/;
const MAX_LINKS = 500;
const MAX_PARTS = 200;

function toBinary(bytes: Uint8Array): string {
	let out = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return out;
}
const fromBinary = (s: string) => {
	const out = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
	return out;
};

function decodeTransfer(body: Uint8Array, encoding: string): Uint8Array {
	const e = encoding.trim().toLowerCase();
	if (e === 'base64') {
		// S'arrête à la première ligne étrangère : pied de page copié avec le message.
		const lines = toBinary(body).split(/\r?\n/);
		const end = lines.findIndex((l) => /[^A-Za-z0-9+/=\s]/.test(l));
		const text = (end > 0 ? lines.slice(0, end) : lines).join('');
		const clean = text.replace(/=[^]*$/, '').replace(/[^A-Za-z0-9+/]/g, '');
		try {
			return fromBinary(atob(clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0))));
		} catch {
			return body;
		}
	}
	if (e === 'quoted-printable')
		return fromBinary(
			toBinary(body)
				.replace(/=\r?\n/g, '')
				.replace(/=([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
		);
	return body;
}

/** Paramètre MIME, formes RFC 2231 (`nom*=utf-8''…`, `nom*0=`) comprises. */
export function param(value: string, name: string): string {
	const found = new Map<string, string>();
	for (const m of value
		.slice(0, 5000)
		.matchAll(/;\s*([a-z0-9*_-]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;\s]*)/gi))
		found.set(m[1]!.toLowerCase(), m[2]!.replace(/^"([\s\S]*)"$/, '$1').replace(/\\(.)/g, '$1'));
	if (found.has(name)) return decodeWords(found.get(name)!);
	let joined = found.get(`${name}*`) ?? '';
	let encoded = joined !== '';
	for (let i = 0; !found.has(`${name}*`) && i < 50; i++) {
		const part = found.get(`${name}*${i}`) ?? found.get(`${name}*${i}*`);
		if (part === undefined) break;
		encoded ||= found.has(`${name}*${i}*`);
		joined += part;
	}
	if (!encoded) return joined;
	const [, charset, rest] = /^([^']*)'[^']*'([\s\S]*)$/.exec(joined) ?? ['', 'utf-8', joined];
	const bytes = fromBinary(
		rest!.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
	);
	try {
		return new TextDecoder(charset || 'utf-8').decode(bytes);
	} catch {
		return rest!;
	}
}

const NAMED: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};
const entities = (s: string) =>
	s.replace(
		/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,6}));?/gi,
		(all, hex?: string, dec?: string, name?: string) => {
			if (name) return NAMED[name.toLowerCase()] ?? all;
			const n = hex ? parseInt(hex, 16) : Number(dec);
			return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
		}
	);
const attribute = (tag: string, name: string) => {
	const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(
		tag.slice(0, 8000)
	);
	return m ? entities(m[1] ?? m[2] ?? m[3] ?? '').trim() : '';
};

function makeLink(href: string, text: string): Link {
	let host = '';
	let userinfo = false;
	try {
		const u = new URL(href);
		if (/^https?:$/.test(u.protocol)) {
			host = u.hostname.replace(/^\[|\]$/g, '');
			userinfo = u.username !== '';
		}
	} catch {
		/* adresse relative ou illisible */
	}
	const hidden = hiddenUrl(href.slice(0, 2000));
	const targetHost = hidden ? new URL(hidden.url).hostname : '';
	const elsewhere =
		!!targetHost && (orgDomain(targetHost) || targetHost) !== (orgDomain(host) || host);
	const t = text.replace(/\s+/g, ' ').trim().slice(0, 200);
	const said = /^(?:https?:\/\/)?((?:[\p{L}\d-]+\.)+[\p{L}]{2,24})(?:[/:?#]\S*)?$/iu.exec(t);
	return {
		href: href.slice(0, 2000),
		host,
		text: t,
		shown: said && !isIp(said[1]!) ? said[1]!.toLowerCase() : '',
		userinfo,
		target: elsewhere ? hidden!.url : '',
		targetHost: elsewhere ? targetHost : '',
		encoded: elsewhere && hidden!.encoded
	};
}

function scanHtml(html: string, out: Content) {
	const lower = html.toLowerCase();
	const each = (open: string, use: (tag: string, end: number) => void) => {
		for (
			let i = lower.indexOf(open);
			i >= 0 && out.links.length < MAX_LINKS;
			i = lower.indexOf(open, i + 1)
		) {
			if (!/[\s/>]/.test(lower[i + open.length] ?? '')) continue;
			const end = html.indexOf('>', i);
			if (end < 0) break;
			use(html.slice(i, end + 1), end);
		}
	};
	each('<a', (tag, end) => {
		const href = attribute(tag, 'href');
		if (!href || href.startsWith('#') || /^(mailto|tel|cid):/i.test(href)) return;
		const window_ = html.slice(end + 1, end + 2000);
		const close = window_.toLowerCase().indexOf('</a');
		out.links.push(
			makeLink(href, entities(window_.slice(0, close < 0 ? 200 : close).replace(/<[^>]*>/g, ' ')))
		);
	});
	each('<form', () => (out.forms = true));
	each('<img', (tag) => {
		const { host } = makeLink(attribute(tag, 'src'), '');
		if (host && !out.remoteImages.includes(host) && out.remoteImages.length < 50)
			out.remoteImages.push(host);
	});
}

/** Texte d'une page, sans balises, styles ni scripts. */
const visibleText = (html: string) =>
	entities(
		html
			.slice(0, 500_000)
			.split(/<(?=style|script)/i)
			.map((s, i) => (i ? s.replace(/^[^]*?<\/(?:style|script)/i, '<') : s))
			.join('')
			.replace(/<[^>]*>/g, ' ')
	);

function splitParts(body: Uint8Array, boundary: string): Uint8Array[] {
	const text = `\n${toBinary(body)}`;
	const mark = `\n--${boundary}`;
	const parts: Uint8Array[] = [];
	let at = text.indexOf(mark);
	while (at >= 0 && parts.length < MAX_PARTS) {
		if (text.startsWith('--', at + mark.length)) break;
		const start = text.indexOf('\n', at + mark.length);
		if (start < 0) break;
		const end = text.indexOf(mark, start);
		// Décalage de 1 : le saut de ligne ajouté en tête.
		parts.push(
			body.subarray(start, end < 0 ? undefined : text[end - 1] === '\r' ? end - 2 : end - 1)
		);
		at = end;
	}
	return parts;
}

/** Fichiers glissés dans le texte (uuencode), usage ancien encore employé pour passer les filtres. */
function readUuencoded(text: string, add: (name: string, bytes: Uint8Array) => void) {
	for (const m of text.matchAll(/^begin [0-7]{3,4} (\S.*)\r?\n([^]*?)^end\s*$/gm)) {
		const out: number[] = [];
		for (const line of m[2]!.split(/\r?\n/)) {
			const size = (line.charCodeAt(0) - 32) & 63;
			if (!line || !size) continue;
			const v = [...line.slice(1)].map((c) => (c.charCodeAt(0) - 32) & 63);
			const row: number[] = [];
			for (let i = 0; i < v.length; i += 4) {
				const [a = 0, b = 0, c = 0, d = 0] = v.slice(i, i + 4);
				row.push((a << 2) | (b >> 4), ((b & 15) << 4) | (c >> 2), ((c & 3) << 6) | d);
			}
			for (const x of row.slice(0, size)) out.push(x);
		}
		add(m[1]!.trim(), Uint8Array.from(out));
	}
}

export function readContent(message: Message): Content | null {
	if (!message.body) return null;
	const out: Content = {
		links: [],
		attachments: [],
		forms: false,
		remoteImages: [],
		pressure: [],
		protection: []
	};
	let read = '';
	let budget = MAX_PARTS;
	const attach = (name: string, type: string, bytes: Uint8Array, inner: boolean) => {
		const message = inner || (/\.eml$/i.test(name) && !type.startsWith('multipart/'));
		const subject =
			message && !name
				? (parseMessage(bytes).headers.find((h) => h.key === 'subject')?.decoded ?? '')
				: '';
		const clean = name.trim() || subject || L('(unnamed)', '(sans nom)');
		out.attachments.push({
			name: clean,
			type,
			bytes,
			message,
			risk: EXEC.test(clean)
				? 'executable'
				: /\.(s?html?|xhtml|svg|mht(ml)?)$/i.test(clean) || type === 'text/html'
					? 'html'
					: ARCHIVE.test(clean)
						? 'archive'
						: '',
			disguised:
				HIDDEN.test(clean) || (FAKE.test(clean) && EXEC.test(clean)) || /\s{5,}\.\w+$/.test(clean)
		});
	};
	const walk = (headers: Header[], body: Uint8Array, depth: number) => {
		if (depth > 12 || budget-- <= 0) return;
		const value = (name: string) => headers.find((h) => h.key === name)?.value ?? '';
		const contentType = value('content-type') || 'text/plain';
		const type = contentType.split(';')[0]!.trim().toLowerCase();
		const boundary = type.startsWith('multipart/') ? param(contentType, 'boundary') : '';
		if (boundary) {
			for (const part of splitParts(body, boundary)) {
				// Une partie qui commence par une ligne vide n'a pas d'en-têtes.
				const bare = part[0] === 10 || (part[0] === 13 && part[1] === 10);
				const sub = bare ? { headers: [], body: part } : parseMessage(part);
				if (sub.body) walk(sub.headers, sub.body, depth + 1);
			}
			return;
		}
		const disposition = value('content-disposition');
		const name = param(disposition, 'filename') || param(contentType, 'name');
		const bytes = decodeTransfer(body, value('content-transfer-encoding'));
		const smime = smimeOf(type, param(contentType, 'smime-type'));
		if (smime) out.protection.push(smime);
		if (/^application\/pgp-(signature|keys)$/.test(type) || /\.(asc|pgp|gpg)$/i.test(name))
			out.protection.push(...findPgp(toBinary(bytes)));
		// Parties de service d'un message signé ou chiffré : déjà annoncées, ce ne sont pas des fichiers.
		if (!name && (smime?.what === 'signed' || /^application\/pgp-/.test(type))) return;
		const inner = type === 'message/rfc822' || type === 'message/global';
		if (
			name ||
			inner ||
			/^\s*attachment/i.test(disposition) ||
			!/^(text|multipart|message)\//.test(type)
		)
			return attach(name, type, bytes, inner);
		if (!type.startsWith('text/')) return;
		let text: string;
		try {
			text = new TextDecoder(param(contentType, 'charset') || 'utf-8').decode(bytes);
		} catch {
			text = new TextDecoder().decode(bytes);
		}
		out.protection.push(...findPgp(type === 'text/html' ? visibleText(text) : text));
		readUuencoded(text, (n, b) => attach(n, 'uuencode', b, false));
		if (read.length < 100_000) read += `${type === 'text/html' ? visibleText(text) : text}\n`;
		if (type === 'text/html') scanHtml(text, out);
		else
			for (const m of text.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
				if (out.links.length >= MAX_LINKS) break;
				const href = m[0].replace(/[.,;:!?]+$/, '');
				if (!out.links.some((l) => l.href === href)) out.links.push(makeLink(href, ''));
			}
	};
	const body = toBinary(message.body);
	// Le type et l'encodage annoncés décrivent alors le contenu déchiffré, pas ce bloc.
	if (isLocked(body)) out.protection.push(...findPgp(body.trim()));
	else walk(message.headers, message.body, 0);
	out.pressure = readPressure(read);
	return out;
}
