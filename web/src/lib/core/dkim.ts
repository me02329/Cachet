/** Vérification DKIM locale (RFC 6376) : empreinte du corps hors ligne, signature avec la clé publiée. */
import { L } from '#lib/i18n.svelte.ts';
import { parseTags, type DkimSignature } from './authres';
import type { Header, Message } from './headers';

export type BodyCheck =
	| { state: 'ok' | 'different'; computed: string; claimed: string; partial: boolean }
	| { state: 'unverifiable'; reason: string };

function toBinary(bytes: Uint8Array): string {
	let out = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return out;
}
const fromBinary = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const b64 = (buf: ArrayBuffer) => btoa(toBinary(new Uint8Array(buf)));
const fromB64 = (s: string) => fromBinary(atob(s.replace(/\s+/g, '')));

export function canonicalBody(body: Uint8Array, mode: string): string {
	let lines = toBinary(body).split(/\r\n|\n/);
	if (mode === 'relaxed') lines = lines.map((l) => l.replace(/[ \t]+/g, ' ').replace(/ $/, ''));
	let end = lines.length;
	while (end > 0 && lines[end - 1] === '') end--;
	if (end === 0) return mode === 'relaxed' ? '' : '\r\n';
	return lines.slice(0, end).join('\r\n') + '\r\n';
}

export function canonicalHeader(raw: string, mode: string): string {
	if (mode !== 'relaxed') return raw;
	const cut = raw.indexOf(':');
	const value = raw
		.slice(cut + 1)
		.replace(/\r\n/g, '')
		.replace(/[ \t]+/g, ' ')
		.trim();
	return `${raw.slice(0, cut).trim().toLowerCase()}:${value}`;
}

const modes = (sig: DkimSignature) => {
	const [h = 'simple', b = 'simple'] = (sig.tags.c ?? '').toLowerCase().split('/');
	return { header: h || 'simple', body: b };
};
const hashName = (sig: DkimSignature) => (sig.algorithm.endsWith('sha1') ? 'SHA-1' : 'SHA-256');

export async function checkBody(message: Message, sig: DkimSignature): Promise<BodyCheck> {
	if (!message.body)
		return {
			state: 'unverifiable',
			reason: L('The message body is not provided.', "Le corps du message n'est pas fourni.")
		};
	if (!message.exact)
		return {
			state: 'unverifiable',
			reason: L(
				'Copy and paste alters the body: open the .eml file.',
				'Un copier-coller altère le corps : ouvrir le fichier .eml.'
			)
		};
	if (!sig.tags.bh)
		return {
			state: 'unverifiable',
			reason: L('The signature has no bh= field.', 'La signature ne contient pas de champ bh=.')
		};
	let body = canonicalBody(message.body, modes(sig).body);
	const limit = /^\d{1,10}$/.test(sig.tags.l ?? '') ? Number(sig.tags.l) : null;
	const partial = limit !== null && limit < body.length;
	if (limit !== null) body = body.slice(0, limit);
	const computed = b64(await crypto.subtle.digest(hashName(sig), fromBinary(body)));
	const claimed = sig.tags.bh.replace(/\s+/g, '');
	return { state: computed === claimed ? 'ok' : 'different', computed, claimed, partial };
}

/** Texte exact couvert par la signature. */
export function signedData(headers: Header[], sig: DkimSignature): string {
	const mode = modes(sig).header;
	const used = new Set<number>();
	let out = '';
	for (const name of sig.signedHeaders) {
		// Un champ répété se consomme de bas en haut ; un champ absent compte pour vide.
		const h = headers.findLast((x) => x.key === name && !used.has(x.index) && x !== sig.header);
		if (!h) continue;
		used.add(h.index);
		out += canonicalHeader(h.raw, mode) + '\r\n';
	}
	return out + canonicalHeader(sig.header.raw.replace(/([;:]\s*b\s*=)[^;]*/, '$1'), mode);
}

export interface KeyCheck {
	state: 'valid' | 'invalid' | 'unverifiable';
	detail: string;
	bits: number | null;
}

/** `record` : enregistrement TXT de `<sélecteur>._domainkey.<domaine>`. */
export async function checkSignature(
	headers: Header[],
	sig: DkimSignature,
	record: string
): Promise<KeyCheck> {
	const key = parseTags(record);
	if (key.p === '')
		return {
			state: 'unverifiable',
			detail: L(
				'The domain has withdrawn this key (empty p=): common for an old message, suspicious for a recent one.',
				'Le domaine a retiré cette clé (p= vide) : courant pour un message ancien, suspect pour un message récent.'
			),
			bits: null
		};
	if (!key.p)
		return {
			state: 'unverifiable',
			detail: L('The record contains no key.', "L'enregistrement ne contient pas de clé."),
			bits: null
		};
	try {
		const data = new TextEncoder().encode(signedData(headers, sig));
		const signature = fromB64(sig.tags.b ?? '');
		let ok: boolean;
		let bits: number | null = null;
		if (sig.algorithm.startsWith('ed25519')) {
			const k = await crypto.subtle.importKey('raw', fromB64(key.p), 'Ed25519', false, ['verify']);
			ok = await crypto.subtle.verify(
				'Ed25519',
				k,
				signature,
				await crypto.subtle.digest('SHA-256', data)
			);
		} else {
			const alg = { name: 'RSASSA-PKCS1-v1_5', hash: hashName(sig) };
			const k = await crypto.subtle.importKey('spki', fromB64(key.p), alg, false, ['verify']);
			bits = (k.algorithm as RsaKeyAlgorithm).modulusLength;
			ok = await crypto.subtle.verify(alg.name, k, signature, data);
		}
		return ok
			? {
					state: 'valid',
					detail: L(
						'The signed headers are intact and the published key matches.',
						'Les en-têtes signés sont intacts et la clé publiée correspond.'
					),
					bits
				}
			: {
					state: 'invalid',
					detail: L(
						'The signature does not match the headers or the published key.',
						'La signature ne correspond pas aux en-têtes ou à la clé publiée.'
					),
					bits
				};
	} catch {
		return {
			state: 'unverifiable',
			detail: L(
				'Key or signature this browser cannot read.',
				'Clé ou signature illisible par ce navigateur.'
			),
			bits: null
		};
	}
}
