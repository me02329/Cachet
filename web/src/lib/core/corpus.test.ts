/** Courriels fictifs des labs d'Ariane, qualifiés à la main : le verdict attendu est celui du corrigé. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';

const read = (name: string) =>
	analyze(new Uint8Array(readFileSync(new URL(`./fixtures/${name}.eml`, import.meta.url))), {
		now: Date.UTC(2026, 9, 20)
	});

describe('labs Ariane', () => {
	it.each([
		['00-relance-facture', 'high', ['dmarc-fail', 'reply-to']],
		['02-colis', 'none', ['text-pressure']],
		['03-quota-messagerie', 'medium', ['lookalike', 'link-lookalike', 'text-pressure']],
		['04-direction-virement', 'medium', ['text-pressure']],
		['05-changement-rib', 'high', ['reply-lookalike']]
	])('fraude %s : %s', (name, level, expected) => {
		const a = read(name);
		expect(a.findings.map((f) => f.id)).toEqual(expect.arrayContaining(expected));
		expect(a.findings.map((f) => f.id)).not.toContain('auth-forged');
		expect(a.verdict.level).toBe(level);
	});
	it.each(['01-lettre-information', '06-enquete-rh'])('légitime %s : aucune alerte', (name) => {
		const a = read(name);
		expect(a.verdict.level).toBe('none');
		expect(a.findings.filter((f) => f.severity !== 'info')).toEqual([]);
	});
});
