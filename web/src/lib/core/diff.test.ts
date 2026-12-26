import { describe, expect, it } from 'vitest';
import { diffHeaders, diffWords } from './diff';
import { parseMessage } from './headers';

const changed = (parts: { text: string; same: boolean }[]) =>
	parts.filter((p) => !p.same).map((p) => p.text);

describe('comparaison des en-têtes', () => {
	it('isole le mot qui change dans un domaine', () => {
		const [l, r] = diffWords('billing@supplier.example', 'billing@suppiier.example');
		expect(changed(l)).toEqual(['supplier']);
		expect(changed(r)).toEqual(['suppiier']);
	});
	it('les morceaux redonnent le texte entier', () => {
		const [a, b] = ['from a.example by b.example; 1', 'from c.example (x) by b.example; 2'];
		const [l, r] = diffWords(a, b);
		expect(l.map((p) => p.text).join('')).toBe(a);
		expect(r.map((p) => p.text).join('')).toBe(b);
	});
	it('rien en commun, ou trop long : tout est différent', () => {
		expect(diffWords('<a>', '<b>')[0]).toEqual([{ text: '<a>', same: false }]);
		expect(diffWords('a '.repeat(900), 'a b')[0]).toHaveLength(1);
	});
	it('aligne les champs répétés et signale les absents', () => {
		const [a, b] = [
			'Received: from un\nReceived: from deux\nFrom: a@b.example\nX-Mailer: M',
			'Received: from un\nFrom: a@c.example'
		].map((t) => parseMessage(t).headers) as [never[], never[]];
		const rows = diffHeaders(a, b);
		const by = (name: string) => rows.filter((r) => r.name === name);
		expect(by('Received').map((r) => [r.same, r.usual, r.right === null])).toEqual([
			[true, true, false],
			[false, true, true]
		]);
		expect(by('From')[0]).toMatchObject({ same: false, usual: false });
		expect(by('X-Mailer')[0]!.right).toBeNull();
		expect(diffHeaders(a, a).every((r) => r.same)).toBe(true);
	});
});
