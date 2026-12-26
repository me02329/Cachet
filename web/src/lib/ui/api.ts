/** Échanges avec l'exécutable local. Tout le reste fonctionne sans lui. */
import type { RecordType } from '#lib/core/dns.ts';

// En-tête exigé par l'exécutable : une page tierce ne peut pas l'envoyer sans accord CORS.
const HEADERS = { 'X-Cachet': '1' };

export async function status(): Promise<{ version: string } | null> {
	try {
		const r = await fetch('/api/status', { headers: HEADERS });
		const body: unknown = r.ok ? await r.json() : null;
		return body && typeof body === 'object' && 'version' in body
			? (body as { version: string })
			: null;
	} catch {
		return null;
	}
}

export async function quit(): Promise<boolean> {
	try {
		return (await fetch('/api/quit', { method: 'POST', headers: HEADERS })).ok;
	} catch {
		return false;
	}
}

export async function openedFile(token: string): Promise<Uint8Array | null> {
	try {
		const r = await fetch(`/api/message/${encodeURIComponent(token)}`, { headers: HEADERS });
		return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
	} catch {
		return null;
	}
}

export async function resolveDns(name: string, type: RecordType): Promise<string[]> {
	const q = new URLSearchParams({ name, type });
	const r = await fetch(`/api/dns?${q}`, { headers: HEADERS });
	if (!r.ok) throw new Error('DNS indisponible');
	return ((await r.json()) as { records: string[] }).records;
}
