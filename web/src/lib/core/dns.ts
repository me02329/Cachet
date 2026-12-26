/** Contrôles DNS à la demande : SPF évalué (RFC 7208), DMARC par remontée d'arbre (RFC 9989). */
import { L } from '#lib/i18n.svelte.ts';
import { parseTags } from './authres';
import { isIpv4, isIpv6, orgDomain } from './domain';

export type RecordType = 'TXT' | 'A' | 'AAAA' | 'MX' | 'PTR';
/** Renvoie [] si le nom n'existe pas ; lève une erreur si le résolveur ne répond pas. */
export type Resolver = (name: string, type: RecordType) => Promise<string[]>;

export type SpfResult =
	'pass' | 'fail' | 'softfail' | 'neutral' | 'none' | 'temperror' | 'permerror';
export interface SpfStep {
	depth: number;
	domain: string;
	term: string;
	matched: boolean;
}
export interface SpfReport {
	result: SpfResult;
	record: string;
	lookups: number;
	steps: SpfStep[];
	detail: string;
}

function ipBits(ip: string): { bits: bigint; size: number } | null {
	if (isIpv4(ip))
		return { bits: ip.split('.').reduce((a, x) => (a << 8n) + BigInt(x), 0n), size: 32 };
	if (!isIpv6(ip)) return null;
	const mapped = /^::ffff:([\d.]+)$/i.exec(ip);
	if (mapped) return ipBits(mapped[1]!);
	const v4 = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
	if (v4) {
		const n = Number(ipBits(v4[2]!)!.bits);
		return ipBits(`${v4[1]}${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`);
	}
	const [a = '', b] = ip.split('::');
	const left = a ? a.split(':') : [];
	const right = b ? b.split(':') : [];
	const mid = b === undefined ? [] : Array<string>(8 - left.length - right.length).fill('0');
	return {
		bits: [...left, ...mid, ...right].reduce((n, g) => (n << 16n) + BigInt(parseInt(g, 16)), 0n),
		size: 128
	};
}
export function inCidr(ip: string, network: string, prefix: number | null): boolean {
	const a = ipBits(ip);
	const b = ipBits(network);
	if (!a || !b || a.size !== b.size) return false;
	const p = prefix ?? a.size;
	if (p < 0 || p > a.size) return false;
	const shift = BigInt(a.size - p);
	return a.bits >> shift === b.bits >> shift;
}

class SpfError extends Error {
	constructor(
		readonly result: 'permerror' | 'temperror',
		message: string
	) {
		super(message);
	}
}

function reverseIp(ip: string): string {
	const { bits, size } = ipBits(ip)!;
	const step = size === 32 ? 8n : 4n;
	const parts: string[] = [];
	for (let i = 0n; i < BigInt(size); i += step)
		parts.push(((bits >> i) & ((1n << step) - 1n)).toString(size === 32 ? 10 : 16));
	return parts.join('.');
}

export async function evaluateSpf(
	ip: string,
	domain: string,
	sender: string,
	resolve: Resolver
): Promise<SpfReport> {
	const steps: SpfStep[] = [];
	const state = { lookups: 0, record: '' };
	const spend = () => {
		if (++state.lookups > 10)
			throw new SpfError(
				'permerror',
				L('More than 10 DNS lookups needed.', 'Plus de 10 requêtes DNS nécessaires.')
			);
	};
	const query = async (name: string, type: RecordType, count = true) => {
		if (count) spend();
		try {
			return await resolve(name, type);
		} catch {
			throw new SpfError(
				'temperror',
				L(`DNS does not answer for ${name}.`, `Le DNS ne répond pas pour ${name}.`)
			);
		}
	};
	const macro = (spec: string, d: string) =>
		spec.replace(
			/%\{([slodiphv])(\d*)(r?)([^}]*)\}|%%|%_|%-/gi,
			(m, l: string | undefined, n, r, sep) => {
				if (!l) return m === '%%' ? '%' : m === '%_' ? ' ' : '%20';
				const at = sender.lastIndexOf('@');
				const v6 = !isIpv4(ip);
				const v: Record<string, string> = {
					s: sender,
					l: sender.slice(0, at) || 'postmaster',
					o: sender.slice(at + 1),
					d,
					i: v6 ? reverseIp(ip).split('.').reverse().join('.') : ip,
					p: 'unknown',
					h: d,
					v: v6 ? 'ip6' : 'in-addr'
				};
				let parts = v[l.toLowerCase()]!.split(
					new RegExp(`[${(sep || '.').replace(/[^.+,/_=-]/g, '').replace(/-/g, '\\-') || '.'}]`)
				);
				if (r) parts.reverse();
				if (n) parts = parts.slice(-Number(n));
				return parts.join('.');
			}
		);

	const hostMatch = async (host: string, p4: number | null, p6: number | null) => {
		const v4 = isIpv4(ip);
		const ips = await query(host, v4 ? 'A' : 'AAAA', false);
		return ips.some((x) => inCidr(ip, x, v4 ? p4 : p6));
	};

	async function check(d: string, depth: number): Promise<SpfResult> {
		const records = (await query(d, 'TXT', false)).filter((r) => /^v=spf1(\s|$)/i.test(r));
		if (!records.length) return 'none';
		if (records.length > 1)
			throw new SpfError(
				'permerror',
				L(`${d} publishes several SPF records.`, `${d} publie plusieurs enregistrements SPF.`)
			);
		if (depth === 0) state.record = records[0]!;
		let redirect = '';
		for (const term of records[0]!.trim().split(/\s+/).slice(1)) {
			const red = /^redirect=(.+)$/i.exec(term);
			if (red) redirect = macro(red[1]!, d);
			if (/^[a-z][\w.-]*=/i.test(term)) continue;
			const m =
				/^([+?~-]?)(all|include|a|mx|ip4|ip6|exists|ptr)(?::([^/]*(?:\/(?!\d)[^/]*)*))?(?:\/(\d+))?(?:\/\/(\d+))?$/i.exec(
					term
				);
			if (!m)
				throw new SpfError(
					'permerror',
					L(`Invalid SPF term at ${d}: ${term}`, `Terme SPF invalide chez ${d} : ${term}`)
				);
			const [, q, mech = '', rawArg] = m;
			const p4 = m[4] ? Number(m[4]) : null;
			const p6 = m[5] ? Number(m[5]) : null;
			const target = rawArg ? macro(rawArg, d) : d;
			const step: SpfStep = { depth, domain: d, term, matched: false };
			steps.push(step);
			switch (mech.toLowerCase()) {
				case 'all':
					step.matched = true;
					break;
				case 'ip4':
				case 'ip6':
					step.matched = inCidr(ip, target, p4);
					break;
				case 'include': {
					spend();
					const r = await check(target, depth + 1);
					if (r === 'none')
						throw new SpfError(
							'permerror',
							L(`include:${target} publishes no SPF.`, `include:${target} ne publie pas de SPF.`)
						);
					step.matched = r === 'pass';
					break;
				}
				case 'a':
					spend();
					step.matched = await hostMatch(target, p4, p6);
					break;
				case 'mx':
					for (const mx of (await query(target, 'MX')).slice(0, 10))
						if (await hostMatch(mx.split(/\s+/).at(-1)!, p4, p6)) {
							step.matched = true;
							break;
						}
					break;
				case 'exists':
					step.matched = (await query(target, 'A')).length > 0;
					break;
				case 'ptr': {
					const names = await query(
						`${reverseIp(ip)}.${isIpv4(ip) ? 'in-addr' : 'ip6'}.arpa`,
						'PTR'
					);
					for (const n of names.slice(0, 10)) {
						const host = n.toLowerCase().replace(/\.$/, '');
						if (
							(host === target || host.endsWith(`.${target}`)) &&
							(await hostMatch(host, null, null))
						)
							step.matched = true;
					}
				}
			}
			if (step.matched)
				return (
					({ '-': 'fail', '~': 'softfail', '?': 'neutral' } as const)[q as '-' | '~' | '?'] ??
					'pass'
				);
		}
		if (redirect) {
			spend();
			const r = await check(redirect, depth + 1);
			if (r === 'none')
				throw new SpfError(
					'permerror',
					L(`redirect=${redirect} publishes no SPF.`, `redirect=${redirect} ne publie pas de SPF.`)
				);
			return r;
		}
		return 'neutral';
	}

	const done = (result: SpfResult, detail: string): SpfReport => ({
		result,
		detail,
		steps,
		...state
	});
	if (!ipBits(ip)) return done('none', L('Unknown IP address.', 'Adresse IP inconnue.'));
	try {
		const result = await check(domain, 0);
		return done(
			result,
			result === 'none' ? L(`${domain} publishes no SPF.`, `${domain} ne publie pas de SPF.`) : ''
		);
	} catch (e) {
		if (e instanceof SpfError) return done(e.result, e.message);
		throw e;
	}
}

export interface DmarcReport {
	record: string;
	/** Nom où l'enregistrement a été trouvé. */
	foundAt: string;
	organizational: string;
	/** Politique applicable au domaine demandé : p= ou sp=. */
	policy: string;
	tags: Record<string, string>;
	queried: string[];
}

/** Remontée d'arbre : 8 requêtes au plus, arrêt sur psd=y ou psd=n (RFC 9989 §4.10). */
export async function discoverDmarc(domain: string, resolve: Resolver): Promise<DmarcReport> {
	const labels = domain.toLowerCase().replace(/\.$/, '').split('.');
	const queried: string[] = [];
	const found: { name: string; record: string; tags: Record<string, string> }[] = [];
	let rest = labels;
	for (let i = 0; rest.length > 0 && i < 8; i++) {
		const name = rest.join('.');
		queried.push(name);
		const records = (await resolve(`_dmarc.${name}`, 'TXT')).filter((r) =>
			/^v=DMARC1\s*(;|$)/i.test(r)
		);
		if (records.length === 1) {
			const tags = parseTags(records[0]!);
			found.push({ name, record: records[0]!, tags });
			if (/^[yn]$/i.test(tags.psd ?? '')) break;
		}
		rest = rest.length > 8 ? rest.slice(-7) : rest.slice(1);
	}
	const psdNo = found.find((f) => f.tags.psd?.toLowerCase() === 'n');
	const psdYes = found.find((f) => f.tags.psd?.toLowerCase() === 'y' && f.name !== domain);
	const below = psdYes ? labels.slice(-(psdYes.name.split('.').length + 1)).join('.') : '';
	const organizational = psdNo?.name || below || found.at(-1)?.name || orgDomain(domain) || domain;
	const chosen =
		found.find((f) => f.name === labels.join('.')) ??
		found.find((f) => f.name === organizational) ??
		found.at(-1);
	const tags = chosen?.tags ?? {};
	const own = chosen?.name === labels.join('.');
	return {
		record: chosen?.record ?? '',
		foundAt: chosen?.name ?? '',
		organizational,
		policy: ((own ? tags.p : (tags.sp ?? tags.p)) ?? (chosen ? 'none' : '')).toLowerCase(),
		tags,
		queried
	};
}

/** Noms DNS à demander pour savoir qui est une adresse IP. */
export const ipNames = (ip: string) => {
	const v4 = isIpv4(ip);
	const reversed = reverseIp(ip);
	return {
		reverse: `${reversed}.${v4 ? 'in-addr' : 'ip6'}.arpa`,
		// Service public de Team Cymru : opérateur d'une adresse, en DNS.
		owner: `${reversed}.${v4 ? 'origin' : 'origin6'}.asn.cymru.com`
	};
};
export interface IpReport {
	/** Noms inverses. Seuls ceux qui ramènent à la même adresse sont `confirmed`. */
	names: { host: string; confirmed: boolean }[];
	/** Un nom confirmé est-il dans le domaine de l'expéditeur ? */
	matches: boolean;
}
/** Nom inverse, puis retour : n'importe qui peut écrire le nom d'autrui dans son propre inverse. */
export async function reverseLookup(
	ip: string,
	domain: string,
	resolve: Resolver
): Promise<IpReport> {
	const hosts = (await resolve(ipNames(ip).reverse, 'PTR'))
		.slice(0, 3)
		.map((h) => h.toLowerCase().replace(/\.$/, ''));
	const names = await Promise.all(
		hosts.map(async (host) => ({
			host,
			confirmed: (await resolve(host, isIpv4(ip) ? 'A' : 'AAAA')).some((x) => inCidr(ip, x, null))
		}))
	);
	const org = orgDomain(domain);
	return { names, matches: !!org && names.some((n) => n.confirmed && orgDomain(n.host) === org) };
}
export interface IpOwner {
	asn: string;
	name: string;
	country: string;
	network: string;
}
export async function ipOwner(ip: string, resolve: Resolver): Promise<IpOwner | null> {
	// « 15169 | 8.8.8.0/24 | US | arin | 2023-12-28 », puis « 15169 | US | arin | … | GOOGLE, US ».
	const [record] = await resolve(ipNames(ip).owner, 'TXT');
	const [asns = '', network = '', country = ''] = (record ?? '').split('|').map((x) => x.trim());
	const asn = /^\d+/.exec(asns)?.[0];
	if (!asn) return null;
	const [about] = await resolve(`AS${asn}.asn.cymru.com`, 'TXT');
	const name = about?.split('|').at(-1)?.trim() ?? '';
	return { asn, name, country, network };
}
