import { L } from '#lib/i18n.svelte.ts';
import { decodeText, looksRaw } from '#lib/core/intake.ts';
import { headersFromMsg, isMsg } from '#lib/core/msg.ts';
import { MAX_BYTES } from './session.svelte.ts';

/** Un .eml est gardé en octets exacts (DKIM) ; un .msg d'Outlook ne livre que ses en-têtes. */
export function decodeFile(bytes: Uint8Array): { input: string | Uint8Array } | { error: string } {
	if (!isMsg(bytes)) return { input: looksRaw(bytes) ? bytes : decodeText(bytes) };
	const headers = headersFromMsg(bytes);
	return headers
		? { input: headers }
		: {
				error: L(
					'This Outlook file contains no transport headers: internal message, draft or sent item.',
					"Ce fichier Outlook ne contient pas d'en-têtes de transport : message interne, brouillon ou élément envoyé."
				)
			};
}

export async function readFile(
	file: File
): Promise<{ input: string | Uint8Array } | { error: string }> {
	if (file.size > MAX_BYTES)
		return {
			error: L('File too large (25 MB at most).', 'Fichier trop volumineux (25 Mo au plus).')
		};
	try {
		return decodeFile(new Uint8Array(await file.arrayBuffer()));
	} catch {
		return { error: L('This file could not be read.', "Ce fichier n'a pas pu être lu.") };
	}
}

export function download(name: string, type: string, content: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
