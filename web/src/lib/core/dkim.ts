/** Vérification DKIM hors ligne (RFC 6376) : l'empreinte du corps, sans la clé publiée. */
import { L } from '#lib/i18n.svelte.ts';
import type { DkimSignature } from './authres';
import type { Message } from './headers';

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

export function canonicalBody(body: Uint8Array, mode: string): string {
	let lines = toBinary(body).split(/\r\n|\n/);
	if (mode === 'relaxed') lines = lines.map((l) => l.replace(/[ \t]+/g, ' ').replace(/ $/, ''));
	let end = lines.length;
	while (end > 0 && lines[end - 1] === '') end--;
	if (end === 0) return mode === 'relaxed' ? '' : '\r\n';
	return lines.slice(0, end).join('\r\n') + '\r\n';
}

const bodyMode = (sig: DkimSignature) => (sig.tags.c ?? '').toLowerCase().split('/')[1] ?? 'simple';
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
	let body = canonicalBody(message.body, bodyMode(sig));
	const limit = /^\d{1,10}$/.test(sig.tags.l ?? '') ? Number(sig.tags.l) : null;
	const partial = limit !== null && limit < body.length;
	if (limit !== null) body = body.slice(0, limit);
	const computed = b64(await crypto.subtle.digest(hashName(sig), fromBinary(body)));
	const claimed = sig.tags.bh.replace(/\s+/g, '');
	return { state: computed === claimed ? 'ok' : 'different', computed, claimed, partial };
}
