/** Dates RFC 5322 : analyse maison, `Date.parse` varie d'un navigateur à l'autre. */
import { L } from '#lib/i18n.svelte.ts';
export interface MailDate {
	epoch: number;
	/** Décalage annoncé, en minutes ; null si la zone est inconnue. */
	offset: number | null;
	/** Le jour de semaine écrit ne correspond pas à la date. */
	weekdayMismatch: boolean;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const ZONES: Record<string, number> = {
	ut: 0,
	utc: 0,
	gmt: 0,
	z: 0,
	est: -300,
	edt: -240,
	cst: -360,
	cdt: -300,
	mst: -420,
	mdt: -360,
	pst: -480,
	pdt: -420,
	cet: 60,
	cest: 120,
	bst: 60
};
const RE =
	/(?:([a-z]{3})[a-z]*\s*,?\s*)?(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s-]+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([+-]\d{4}|[a-z]{1,4}\b)?/i;

/** « 2026-04-07 12:16:06.066 +0000 UTC » (serveurs récents) et « Wed Aug 28 10:45:49 2002 +0100 ». */
const ISO =
	/\b(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}:\d{2}(?::\d{2})?)(?:[.,]\d+)?\s*([+-]\d{2}):?(\d{2})?|\b(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}:\d{2}(?::\d{2})?)(?:[.,]\d+)?\s*(Z\b|UTC\b)?/;
const CTIME =
	/\b([a-z]{3})\s+([a-z]{3})\s+(\d{1,2})\s+(\d{1,2}:\d{2}:\d{2})\s+(\d{4})(?:\s+([+-]\d{4}|[a-z]{1,4}\b))?/i;
function usual(text: string): string {
	const c = CTIME.exec(text);
	if (c) return `${c[1]}, ${c[3]} ${c[2]} ${c[5]} ${c[4]} ${c[6] ?? ''}`;
	const i = ISO.exec(text);
	if (!i) return text;
	const [y, m, d, t] = i[1] ? [i[1], i[2], i[3], i[4]] : [i[7], i[8], i[9], i[10]];
	const zone = i[1] ? `${i[5]}${i[6] ?? '00'}` : i[11] ? 'UTC' : '';
	return `${d} ${MONTHS[Number(m) - 1] ?? '?'} ${y} ${t} ${zone}`;
}

export function parseDate(source: string): MailDate | null {
	const text = source.slice(0, 300);
	const m = RE.exec(text) ?? RE.exec(usual(text));
	if (!m) return null;
	const month = MONTHS.indexOf(m[3]!.toLowerCase());
	if (month < 0) return null;
	const day = Number(m[2]);
	let year = Number(m[4]);
	if (m[4]!.length === 2) year += year < 50 ? 2000 : 1900;
	else if (m[4]!.length === 3) year += 1900;
	const h = Number(m[5]);
	const min = Number(m[6]);
	const s = Number(m[7] ?? 0);
	if (h > 23 || min > 59 || s > 60) return null;
	const local = Date.UTC(year, month, day, h, min, s);
	const check = new Date(Date.UTC(year, month, day));
	if (check.getUTCDate() !== day || check.getUTCMonth() !== month) return null;
	let offset: number | null = null;
	const zone = m[8];
	if (zone && /^[+-]/.test(zone)) {
		offset = (zone[0] === '-' ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3)));
	} else if (zone) offset = ZONES[zone.toLowerCase()] ?? null;
	const weekday = m[1] ? DAYS.indexOf(m[1].toLowerCase()) : -1;
	return {
		epoch: local - (offset ?? 0) * 60_000,
		offset,
		weekdayMismatch: weekday >= 0 && weekday !== check.getUTCDay()
	};
}

/** « 3 h 04 min », « 12 s », « −2 min » : deux unités au plus. */
export function formatDuration(ms: number): string {
	const sign = ms < 0 ? '−' : '';
	let s = Math.round(Math.abs(ms) / 1000);
	const units: [string, number][] = [
		[L('d', 'j'), 86400],
		['h', 3600],
		['min', 60],
		['s', 1]
	];
	const parts: string[] = [];
	for (const [label, size] of units) {
		const n = Math.floor(s / size);
		if (n) parts.push(`${n} ${label}`);
		s -= n * size;
		if (parts.length === 2) break;
	}
	return parts.length ? sign + parts.join(' ') : '0 s';
}

export function formatDate(epoch: number, offset: number | null = 0): string {
	const d = new Date(epoch + (offset ?? 0) * 60_000);
	if (Number.isNaN(d.getTime())) return L('invalid date', 'date invalide');
	const p = (n: number) => String(n).padStart(2, '0');
	const o = offset ?? 0;
	const zone =
		o === 0
			? 'UTC'
			: `UTC${o < 0 ? '−' : '+'}${p(Math.floor(Math.abs(o) / 60))}:${p(Math.abs(o) % 60)}`;
	const time = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} ${zone}`;
	// Mois en lettres en anglais : 05/12 s'y lit de deux façons.
	const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getUTCMonth()];
	return L(
		`${d.getUTCDate()} ${month} ${d.getUTCFullYear()} ${time}`,
		`${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${time}`
	);
}
