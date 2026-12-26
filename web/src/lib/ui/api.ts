/** Seuls échanges avec l'extérieur, et seulement sur un clic : le DNS, et l'exécutable s'il tourne. */
import { L } from '#lib/i18n.svelte.ts';
import type { RecordType } from '#lib/core/dns.ts';

export type Service = 'local' | 'cloudflare' | 'google';
export const SERVICES: Record<Exclude<Service, 'local'>, { name: string; url: string }> = {
	cloudflare: { name: 'Cloudflare', url: 'https://cloudflare-dns.com/dns-query' },
	google: { name: 'Google', url: 'https://dns.google/resolve' }
};
/** Le service n'a pas répondu : à ne jamais confondre avec « aucun enregistrement ». */
export class DnsFailure extends Error {}

// En-tête exigé par l'exécutable : une page tierce ne peut pas l'envoyer sans accord CORS.
const HEADERS = { 'X-Cachet': '1' };
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);

/** La page est-elle servie par Cachet.exe ? */
export async function hasServer(): Promise<boolean> {
	if (!LOCAL) return false;
	try {
		const r = await fetch('/api/status', { headers: HEADERS });
		return r.ok && ((await r.json()) as { app?: string }).app === 'cachet';
	} catch {
		return false;
	}
}
export async function quit(): Promise<boolean> {
	try {
		return (await fetch('/api/quit', { method: 'POST', headers: HEADERS })).ok;
	} catch {
		return false;
	}
}
/** Fichier déposé sur l'exécutable : jeton à usage unique. */
export async function openedFile(token: string): Promise<Uint8Array | null> {
	try {
		const r = await fetch(`/api/message/${encodeURIComponent(token)}`, { headers: HEADERS });
		return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
	} catch {
		return null;
	}
}

const CODES: Record<RecordType, number> = { A: 1, PTR: 12, MX: 15, TXT: 16, AAAA: 28 };
/** Un TXT long arrive en morceaux entre guillemets, à recoller sans séparateur. */
export const plainTxt = (data: string) =>
	data.startsWith('"')
		? [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]!.replace(/\\(.)/g, '$1')).join('')
		: data;

async function call(url: string, options: RequestInit, who: string): Promise<Response> {
	let r: Response;
	try {
		r = await fetch(url, {
			cache: 'no-store',
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			signal: AbortSignal.timeout(8000),
			...options
		});
	} catch (e) {
		throw new DnsFailure(
			e instanceof DOMException && e.name === 'TimeoutError'
				? L(`${who} did not answer within 8 seconds.`, `${who} n'a pas répondu en 8 secondes.`)
				: L(
						`${who} cannot be reached: no internet connection, or a service blocked by the network.`,
						`${who} est injoignable : pas de connexion internet, ou service bloqué par le réseau.`
					)
		);
	}
	// L'exécutable répond 502 quand les serveurs DNS du poste ne donnent rien.
	if (r.status === 502)
		throw new DnsFailure(
			L(
				`${who} does not answer: no internet connection, or a DNS failure.`,
				`${who} ne répond pas : pas de connexion internet, ou panne DNS.`
			)
		);
	if (!r.ok)
		throw new DnsFailure(
			L(
				`${who} refused the query (error ${r.status}).`,
				`${who} a refusé la requête (erreur ${r.status}).`
			)
		);
	return r;
}

/** Une réponse déjà obtenue n'est pas redemandée pendant le même contrôle. */
export function resolver(service: Service) {
	const seen = new Map<string, Promise<string[]>>();
	const ask = async (name: string, type: RecordType): Promise<string[]> => {
		const q = new URLSearchParams({ name, type });
		if (service === 'local') {
			const who = L('The DNS of this computer', 'Le DNS de ce poste');
			const r = await call(`/api/dns?${q}`, { headers: HEADERS }, who);
			return ((await r.json()) as { records: string[] }).records;
		}
		const { name: who, url } = SERVICES[service];
		const accept = service === 'cloudflare' ? { headers: { Accept: 'application/dns-json' } } : {};
		if (!navigator.onLine)
			throw new DnsFailure(
				L(
					'This computer is not connected to the internet.',
					"Ce poste n'est pas connecté à internet."
				)
			);
		const r = await call(`${url}?${q}`, accept, who);
		const body = (await r.json()) as { Status: number; Answer?: { type: number; data: string }[] };
		// 0 : réponse ; 3 : nom inexistant. Le reste est une panne, pas une absence.
		if (body.Status !== 0 && body.Status !== 3)
			throw new DnsFailure(
				L(
					`The DNS servers of ${name} do not answer (code ${body.Status}).`,
					`Les serveurs DNS de ${name} ne répondent pas (code ${body.Status}).`
				)
			);
		return (body.Answer ?? [])
			.filter((x) => x.type === CODES[type])
			.map((x) => (type === 'TXT' ? plainTxt(x.data) : x.data.replace(/\.$/, '')));
	};
	return (name: string, type: RecordType) => {
		const key = `${type} ${name.toLowerCase()}`;
		if (!seen.has(key)) seen.set(key, ask(name, type));
		return seen.get(key)!;
	};
}
