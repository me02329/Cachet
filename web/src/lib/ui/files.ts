import { L } from '#lib/i18n.svelte.ts';
import { decodeText, looksRaw, splitMessages } from '#lib/core/intake.ts';
import { headersFromMsg, isMsg } from '#lib/core/msg.ts';
import { MAX_BYTES, type Source } from './workspace.svelte.ts';

/** Un .eml est gardé en octets exacts (DKIM) ; un .msg d'Outlook ne livre que ses en-têtes. */
/** Onglets ouverts d'un coup, au plus : une archive peut contenir des milliers de messages. */
const MAX_OPEN = 20;
type Decoded = { inputs: (string | Uint8Array)[] } | { error: string };
export function decodeFile(bytes: Uint8Array): Decoded {
	if (!isMsg(bytes))
		return { inputs: splitMessages(bytes).map((b) => (looksRaw(b) ? b : decodeText(b))) };
	const headers = headersFromMsg(bytes);
	return headers
		? { inputs: [headers] }
		: {
				error: L(
					'This Outlook file contains no transport headers: internal message, draft or sent item.',
					"Ce fichier Outlook ne contient pas d'en-têtes de transport : message interne, brouillon ou élément envoyé."
				)
			};
}

export async function readFile(file: File): Promise<Decoded> {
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

/** Lit plusieurs fichiers ; ceux qui échouent n'empêchent pas les autres de s'ouvrir. */
export async function readFiles(files: File[]) {
	const sources: Source[] = [];
	const errors: string[] = [];
	for (const file of files) {
		const r = await readFile(file);
		if ('error' in r) errors.push(files.length > 1 ? `${file.name}: ${r.error}` : r.error);
		else
			for (const [i, input] of r.inputs.entries())
				sources.push({ input, label: r.inputs.length > 1 ? `${file.name} (${i + 1})` : file.name });
	}
	if (sources.length > MAX_OPEN) {
		errors.push(
			L(
				`${sources.length} messages found: only the first ${MAX_OPEN} are open.`,
				`${sources.length} messages trouvés : seuls les ${MAX_OPEN} premiers sont ouverts.`
			)
		);
		sources.length = MAX_OPEN;
	}
	return { sources, errors };
}

export function download(name: string, type: string, content: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
