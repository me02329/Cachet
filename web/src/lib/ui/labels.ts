import { L } from '#lib/i18n.svelte.ts';
import type { Encryption } from '#lib/core/received.ts';
import type { Severity } from '#lib/core/rules.ts';
import type { TokenKind } from '#lib/core/format.ts';

export const SEVERITY_INK: Record<Severity, string> = {
	critical: 'text-crit-ink',
	high: 'text-high-ink',
	medium: 'text-mid-ink',
	low: 'text-low-ink',
	info: 'text-info-ink'
};
export const SEVERITY_FILL: Record<Severity, string> = {
	critical: 'bg-crit',
	high: 'bg-high',
	medium: 'bg-mid',
	low: 'bg-low',
	info: 'bg-info'
};
export const SEVERITY_DOT: Record<Severity, string> = {
	critical: 'bg-crit-ink',
	high: 'bg-high-ink',
	medium: 'bg-mid-ink',
	low: 'bg-low-ink',
	info: 'bg-info-ink'
};
export const TOKEN_CLASS: Record<TokenKind, string> = {
	text: '',
	key: 'text-muted',
	domain: 'font-semibold',
	ip: 'font-semibold text-link',
	good: 'font-semibold text-good-ink',
	bad: 'font-semibold text-crit-ink',
	warn: 'font-semibold text-mid-ink',
	dim: 'text-muted',
	blob: 'text-muted'
};
export function resultInk(result: string): string {
	if (['pass', 'bestguesspass', 'softpass', 'valid', 'ok'].includes(result)) return 'text-good-ink';
	if (['fail', 'invalid', 'different', 'permerror'].includes(result)) return 'text-crit-ink';
	if (['softfail', 'temperror', 'policy'].includes(result)) return 'text-mid-ink';
	return 'text-muted';
}
const meaning = (): Record<string, string> => ({
	pass: L('Passed', 'Réussi'),
	fail: L('Failed', 'Échec'),
	softfail: L('Soft fail', 'Échec souple'),
	neutral: L('Neutral', 'Neutre'),
	none: 'Absent',
	temperror: L('DNS error', 'Erreur DNS'),
	permerror: L('Invalid record', 'Enregistrement invalide'),
	bestguesspass: L('Passed by inference', 'Réussi par déduction'),
	softpass: L('Partly passed', 'Réussi en partie'),
	policy: L('Refused by policy', 'Refusé par politique')
});
export const resultLabel = (r: string) => meaning()[r] ?? r;
export const encryptionLabel = (e: Encryption): string =>
	({
		encrypted: L('encrypted', 'chiffré'),
		cleartext: L('cleartext', 'clair'),
		internal: L('internal', 'interne'),
		unknown: L('unknown', 'inconnu')
	})[e];
