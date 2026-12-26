/** Domaines, adresses IP, sosies typographiques. */
import { getDomain, getDomainWithoutSuffix, getPublicSuffix } from 'tldts';

const OPTS = { allowPrivateDomains: true, validateHostname: false };

/**
 * Domaine organisationnel d'après la Public Suffix List embarquée.
 * RFC 9989 le détermine par des requêtes DNS (« tree walk ») : ici on reste hors ligne.
 */
export function orgDomain(host: string | null | undefined): string {
	const h = (host ?? '').toLowerCase().replace(/\.$/, '');
	if (!h || isIp(h)) return '';
	// Chaque organisation Microsoft 365 a son sous-domaine : la Public Suffix List l'ignore.
	const tenant = /(?:^|\.)([^.]+\.onmicrosoft\.com)$/.exec(h);
	if (tenant) return tenant[1]!;
	const d = getDomain(h, OPTS);
	if (d) return d;
	return getPublicSuffix(h, OPTS) === h ? h : '';
}

export const orgLabel = (host: string) => getDomainWithoutSuffix(host, OPTS) ?? '';

export type Alignment = 'strict' | 'relaxed' | 'none';
export function alignment(a: string, b: string): Alignment {
	const x = a.toLowerCase();
	const y = b.toLowerCase();
	if (!x || !y) return 'none';
	if (x === y) return 'strict';
	const org = orgDomain(x);
	return org !== '' && org === orgDomain(y) ? 'relaxed' : 'none';
}

export type IpKind = 'public' | 'privée' | 'locale' | 'documentation' | 'partagée';

export function isIpv4(s: string): boolean {
	const p = s.split('.');
	return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) < 256);
}
export function isIpv6(s: string): boolean {
	if (!/^[0-9a-f:.]{2,45}$/i.test(s) || s.split(':').length < 3) return false;
	const halves = s.split('::');
	if (halves.length > 2) return false;
	const groups = halves.flatMap((h) => (h ? h.split(':') : []));
	const last = groups.at(-1);
	const v4 = last?.includes('.') ? 1 : 0;
	if (v4 && !isIpv4(last!)) return false;
	if (!groups.slice(0, groups.length - v4).every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return false;
	const n = groups.length + v4;
	return halves.length === 2 ? n < 8 : n === 8;
}
export const isIp = (s: string) => isIpv4(s) || isIpv6(s);

export function ipKind(ip: string): IpKind {
	const l = ip.toLowerCase();
	const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(l);
	if (mapped) return ipKind(mapped[1]!);
	if (l.includes(':')) {
		if (l === '::1' || /^fe[89ab]/.test(l)) return 'locale';
		if (/^f[cd]/.test(l)) return 'privée';
		if (/^2001:0?db8:/.test(l)) return 'documentation';
		return 'public';
	}
	const [a = 0, b = 0, c = 0] = l.split('.').map(Number);
	if (a === 127 || a === 0 || (a === 169 && b === 254)) return 'locale';
	if (a === 10 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168)) return 'privée';
	if (a === 100 && b >= 64 && b < 128) return 'partagée';
	if (
		(a === 192 && b === 0 && c === 2) ||
		(a === 198 && b === 51 && c === 100) ||
		(a === 203 && b === 0 && c === 113)
	)
		return 'documentation';
	return 'public';
}
/** Joignable depuis l'extérieur (les plages de documentation servent aux exemples). */
export const isExternalIp = (ip: string) => ['public', 'documentation'].includes(ipKind(ip));

/** Décodage Punycode (RFC 3492) d'un libellé, préfixe « xn-- » compris. */
function decodeLabel(label: string): string {
	if (!label.toLowerCase().startsWith('xn--')) return label;
	const input = label.slice(4).toLowerCase();
	const cut = input.lastIndexOf('-');
	const out = cut > 0 ? [...input.slice(0, cut)].map((c) => c.charCodeAt(0)) : [];
	let n = 128;
	let i = 0;
	let bias = 72;
	for (let pos = cut > 0 ? cut + 1 : 0; pos < input.length;) {
		const old = i;
		let w = 1;
		for (let k = 36; ; k += 36) {
			const c = input.charCodeAt(pos++);
			const digit = c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : 99;
			if (digit === 99) return label;
			i += digit * w;
			const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
			if (digit < t) break;
			w *= 36 - t;
			if (w > 1e9) return label;
		}
		const len = out.length + 1;
		let delta = old === 0 ? Math.floor((i - old) / 700) : (i - old) >> 1;
		delta += Math.floor(delta / len);
		let k = 0;
		for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
		bias = k + Math.floor((36 * delta) / (delta + 38));
		n += Math.floor(i / len);
		i %= len;
		if (n > 0x10ffff) return label;
		out.splice(i++, 0, n);
	}
	return String.fromCodePoint(...out);
}
export const toUnicode = (host: string) => host.split('.').map(decodeLabel).join('.');

/** Caractères d'autres alphabets visuellement proches du latin (sous-ensemble utile). */
const LOOK: Record<string, string> = {
	а: 'a',
	в: 'b',
	е: 'e',
	к: 'k',
	м: 'm',
	н: 'h',
	о: 'o',
	р: 'p',
	с: 'c',
	т: 't',
	у: 'y',
	х: 'x',
	і: 'i',
	ј: 'j',
	ѕ: 's',
	ԁ: 'd',
	ԛ: 'q',
	ԝ: 'w',
	һ: 'h',
	ӏ: 'l',
	ɡ: 'g',
	ı: 'i',
	ʟ: 'l',
	α: 'a',
	β: 'b',
	ε: 'e',
	η: 'n',
	ι: 'i',
	κ: 'k',
	ν: 'v',
	ο: 'o',
	ρ: 'p',
	τ: 't',
	υ: 'u',
	χ: 'x',
	ω: 'w'
};
/** Forme « telle que lue » : deux domaines de même squelette se confondent à l'œil. */
export function skeleton(text: string): string {
	return [...text.normalize('NFKD').toLowerCase()]
		.filter((c) => !/\p{M}/u.test(c))
		.map((c) => LOOK[c] ?? c)
		.join('')
		.replace(/rn/g, 'm')
		.replace(/vv/g, 'w')
		.replace(/0/g, 'o')
		.replace(/[1|i]/g, 'l')
		.replace(/5/g, 's')
		.replace(/3/g, 'e');
}

/** Un même mot mélange latin et cyrillique ou grec. */
export function mixedScripts(text: string): string | null {
	for (const w of text.slice(0, 5000).split(/[^\p{L}]+/u)) {
		const latin = /\p{Script=Latin}/u.test(w);
		if (latin && (/\p{Script=Cyrillic}/u.test(w) || /\p{Script=Greek}/u.test(w))) return w;
	}
	return null;
}

/** Distance d'édition avec transposition, bornée à des libellés de domaine. */
export function editDistance(a: string, b: string): number {
	if (Math.abs(a.length - b.length) > 3 || a.length > 63 || b.length > 63) return 99;
	const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
	for (let j = 0; j <= b.length; j++) d[0]![j] = j;
	for (let i = 1; i <= a.length; i++)
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
				v = Math.min(v, d[i - 2]![j - 2]! + 1);
			d[i]![j] = v;
		}
	return d[a.length]![b.length]!;
}

/** Domaines d'un même exploitant : un relais interne ne doit pas passer pour l'extérieur. */
const FAMILIES = [
	['outlook.com', 'exchangelabs.com', 'office365.com', 'microsoft.com', 'outlook.de'],
	['google.com', 'googlemail.com', 'gmail.com', '1e100.net']
];
export const sameOperator = (org: string): string[] =>
	FAMILIES.find((f) => f.includes(org)) ?? [org];
