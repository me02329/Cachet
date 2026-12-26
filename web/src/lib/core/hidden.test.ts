import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import { extractIocs } from './extract';
import { hiddenUrl } from './hidden';
import { readPressure } from './pressure';

const EVIL = 'https://evil.example/login?a=1';
const b64 = (s: string) => Buffer.from(s).toString('base64');
const hex = (s: string) => Buffer.from(s).toString('hex');

describe('adresse cachée dans un lien', () => {
	it.each([
		['paramètre en clair', `https://t.example/r?url=${encodeURIComponent(EVIL)}`, false],
		['Base64', `https://t.example/r?u=${encodeURIComponent(b64(EVIL))}`, true],
		[
			'Base64 pour URL, dans le chemin',
			`https://t.example/c/${Buffer.from(EVIL).toString('base64url')}/x`,
			true
		],
		[
			'Base64 dans du JSON',
			`https://t.example/r?d=${b64(JSON.stringify({ v: 1, u: EVIL }))}`,
			true
		],
		['hexadécimal', `https://t.example/r#${hex(EVIL)}`, true],
		['ROT13', 'https://t.example/r?u=uggcf://rivy.rknzcyr/ybtva?n=1', true],
		['deux couches', `https://t.example/r?u=${b64(encodeURIComponent(EVIL))}`, true],
		[
			'lien enveloppé par un filtre',
			`https://safe.example/?url=${encodeURIComponent(`https://t.example/r?u=${b64(EVIL)}`)}`,
			true
		]
	])('%s', (_, href, encoded) => {
		expect(hiddenUrl(href)).toEqual({ url: EVIL, encoded });
	});
	it.each([
		'https://a.example/facture/2026/0917?ref=ABCDEFGHIJKLMNOPQRST',
		'https://a.example/?id=0123456789abcdef0123456789abcdef&x=%E0%A4%A',
		'javascript:alert(1)',
		'pas une adresse'
	])('rien dans %s', (href) => {
		expect(hiddenUrl(href)).toBeNull();
	});
	it('apparaît dans les constats et les indicateurs, pas si le site est le même', () => {
		const read = (href: string) =>
			analyze(`From: a@b.example\nContent-Type: text/plain\n\nVoir ${href} merci`);
		const a = read(`https://t.example/r?u=${b64(EVIL)}`);
		expect(a.findings.map((f) => f.id)).toContain('link-hidden');
		expect(extractIocs(a).map((i) => i.value)).toEqual(
			expect.arrayContaining([EVIL, 'evil.example'])
		);
		const same = read(`https://www.t.example/r?u=${b64('https://t.example/compte')}`);
		expect(same.content!.links[0]!.target).toBe('');
	});
});

describe('texte sous pression', () => {
	const kinds = (s: string) => readPressure(s).map((x) => x.kind);
	it('accents, apostrophes et coupures de ligne', () => {
		expect(kinds('Un VIREMENT\nde 10 EUR. N’en parlez à personne.')).toEqual(['money', 'secrecy']);
		expect(kinds('Verify your account within 24 hours')).toEqual(['account', 'urgency']);
	});
	it('cite le passage exact', () => {
		expect(readPressure('😀 Réglez les frais été')[0]!.quote).toBe('😀 Réglez les frais été');
	});
	it('un message courant ne déclenche rien', () => {
		expect(kinds('Bonjour, la facture est jointe. Bonne journée.')).toEqual([]);
	});
});
