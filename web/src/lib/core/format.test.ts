import { describe, expect, it } from 'vitest';
import { formatHeader, readingOrder } from './format';
import { parseMessage } from './headers';
import { SAMPLES } from './samples';

const bare = (s: string) => s.replace(/\s+/g, '');
const lines = (raw: string) =>
	formatHeader(parseMessage(raw).headers[0]!).map((l) => l.map((t) => t.text).join(''));

describe('mise en forme', () => {
	it('ne perd aucun caractère', () => {
		const headers = SAMPLES.flatMap((s) => parseMessage(s.raw).headers);
		for (const h of headers)
			expect(
				bare(
					formatHeader(h)
						.flat()
						.map((t) => t.text)
						.join('')
				)
			).toBe(bare(h.decoded));
	});
	it('une étape par ligne pour Received', () => {
		expect(
			lines(
				'Received: from a.example (x by y [192.0.2.1]) by b.example with ESMTPS id 1 for <c@d.example>; Tue, 15 Dec 2026 09:00:00 +0000'
			)
		).toEqual([
			'from a.example (x by y [192.0.2.1])',
			'by b.example',
			'with ESMTPS id 1 for <c@d.example>;',
			'Tue, 15 Dec 2026 09:00:00 +0000'
		]);
	});
	it('un résultat par ligne, coloré', () => {
		const l = formatHeader(
			parseMessage(
				'Authentication-Results: mx.a.example; spf=pass smtp.mailfrom=b.example; dmarc=fail'
			).headers[0]!
		);
		expect(l).toHaveLength(3);
		expect(l[1]!.map((t) => t.kind)).toEqual([
			'key',
			'good',
			'text',
			'key',
			'text',
			'domain',
			'text'
		]);
		expect(l[2]![1]).toEqual({ text: 'fail', kind: 'bad' });
	});
	it("range l'essentiel d'abord sans oublier de champ", () => {
		for (const s of SAMPLES) {
			const { headers } = parseMessage(s.raw);
			const groups = readingOrder(headers);
			expect(groups[0]!.headers[0]!.key).toBe('from');
			expect(groups.flatMap((g) => g.headers)).toHaveLength(headers.length);
		}
	});

	it('écarte le jargon, sauf verdict ou constat', () => {
		const { headers } = parseMessage(
			'From: a@b.example\nARC-Seal: i=1\nX-MS-Exchange-Organization-SCL: 5\nX-MS-Office365-Filtering-Correlation-Id: 1'
		);
		const technical = (f?: Parameters<typeof readingOrder>[1]) =>
			readingOrder(headers, f)
				.find((g) => g.group === 'Technical fields')
				?.headers.map((h) => h.key);
		expect(technical()).toEqual(['arc-seal', 'x-ms-office365-filtering-correlation-id']);
		expect(technical((h) => h.key === 'arc-seal')).toEqual([
			'x-ms-office365-filtering-correlation-id'
		]);
	});

	it('un code opaque n’est ni étalé ni pris pour un domaine', () => {
		const kinds = (raw: string) =>
			formatHeader(parseMessage(raw).headers[0]!).flatMap((l) => l.map((t) => t.kind));
		expect(kinds(`X-YMail-OSG: ${'lFF0g.QgVM1nO_\n '.repeat(9)}`)).toEqual(['blob']);
		expect(kinds('X-Yahoo-SMTP: eaPXV.SswBB.hIDYpTQMEvOg')).toEqual(['text']);
		expect(kinds('X-Hote: MAIL.B.EXAMPLE')).toEqual(['domain']);
	});
});
