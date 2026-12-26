/** Listes d'adresses RFC 5322 : guillemets, commentaires, groupes. */
import { decodeWords } from './rfc2047';

export interface Address {
	name: string;
	address: string;
	local: string;
	domain: string;
}

/** Découpe au premier niveau, hors guillemets, commentaires et chevrons. */
export function splitTop(text: string, separators: string): string[] {
	const out: string[] = [];
	let buf = '';
	let quoted = false;
	let depth = 0;
	let angle = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i]!;
		if (c === '\\' && (quoted || depth > 0)) {
			buf += c + (text[++i] ?? '');
			continue;
		}
		if (c === '"' && depth === 0) quoted = !quoted;
		else if (!quoted) {
			if (c === '(') depth++;
			else if (c === ')' && depth > 0) depth--;
			else if (depth === 0) {
				if (c === '<') angle = true;
				else if (c === '>') angle = false;
				else if (!angle && separators.includes(c)) {
					out.push(buf);
					buf = '';
					continue;
				}
			}
		}
		buf += c;
	}
	out.push(buf);
	return out;
}

/** Sépare le texte de ses commentaires entre parenthèses (imbriqués compris). */
export function stripComments(text: string): { text: string; comments: string[] } {
	let out = '';
	let depth = 0;
	let quoted = false;
	let buf = '';
	const comments: string[] = [];
	for (let i = 0; i < text.length; i++) {
		const c = text[i]!;
		if (c === '\\') {
			const pair = c + (text[++i] ?? '');
			if (depth) buf += pair;
			else out += pair;
		} else if (c === '"' && !depth) {
			quoted = !quoted;
			out += c;
		} else if (c === '(' && !quoted) {
			if (depth++) buf += c;
		} else if (c === ')' && depth) {
			if (--depth) buf += c;
			else {
				comments.push(buf.trim());
				buf = '';
				out += ' ';
			}
		} else if (depth) buf += c;
		else out += c;
	}
	if (buf) comments.push(buf.trim());
	return { text: out, comments };
}

const unquote = (s: string) =>
	s
		.trim()
		.replace(/^"([\s\S]*)"$/, '$1')
		.replace(/\\(.)/g, '$1')
		.trim();

function parseOne(raw: string): Address | null {
	const { text, comments } = stripComments(raw);
	const open = text.lastIndexOf('<');
	let name: string;
	let address: string;
	if (open >= 0) {
		const close = text.indexOf('>', open);
		address = text.slice(open + 1, close < 0 ? undefined : close).trim();
		name = unquote(text.slice(0, open));
	} else {
		address = text.trim();
		name = comments[0] ?? '';
	}
	// Route source obsolète : <@relais:utilisateur@domaine>.
	address = address.replace(/^@[^:]*:/, '').replace(/^mailto:/i, '');
	if (!address && !name) return null;
	const at = address.lastIndexOf('@');
	return {
		name: decodeWords(name),
		address,
		local: at < 0 ? address : address.slice(0, at),
		domain:
			at < 0
				? ''
				: address
						.slice(at + 1)
						.toLowerCase()
						.replace(/\.$/, '')
	};
}

export function parseAddresses(value: string): Address[] {
	const out: Address[] = [];
	for (const part of splitTop(value, ',;')) {
		// Groupe : « Nom: a@b, c@d; »
		const group = /^\s*(?:"[^"]*"|[^"<@:(]*):(?!\/\/)/.exec(part);
		const a = parseOne(group ? part.slice(group[0].length) : part);
		if (a) out.push(a);
	}
	return out;
}
