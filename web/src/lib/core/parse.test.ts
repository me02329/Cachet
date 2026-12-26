import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseAddresses } from './address';
import { analyze } from './analyze';
import { parseAuthResults } from './authres';
import { formatDuration, parseDate } from './date';
import { alignment, editDistance, ipKind, isIp, orgDomain, skeleton, toUnicode } from './domain';
import { parseMessage, type Header } from './headers';
import { buildRoute, findIp, parseReceived } from './received';
import { decodeWords } from './rfc2047';

const header = (name: string, value: string): Header =>
	parseMessage(`${name}: ${value}`).headers[0]!;
const hop = (value: string) => parseReceived(header('Received', value));

describe('en-têtes', () => {
	it('déplie, garde ordre et doublons, isole le corps', () => {
		const m = parseMessage('From x@y Tue\r\nA: 1\r\n\t2\r\nB: 3\r\nA: 4\r\n\r\nC: corps\r\n');
		expect(m.headers.map((h) => [h.name, h.value])).toEqual([
			['A', '1\t2'],
			['B', '3'],
			['A', '4']
		]);
		expect(new TextDecoder().decode(m.body!)).toBe('C: corps\r\n');
	});
	it('accepte LF, lignes vides en tête, BOM et texte à double interligne', () => {
		expect(parseMessage('\n\n\uFEFFA: 1\nB: 2').headers).toHaveLength(2);
		const doubled = Array.from({ length: 10 }, (_, i) => `H${i}: v`).join('\n\n');
		expect(parseMessage(doubled).headers).toHaveLength(10);
	});
	it('signale les lignes hors format', () => {
		expect(parseMessage(new TextEncoder().encode('A: 1\nn importe quoi\nB: 2')).junk).toEqual([
			'n importe quoi'
		]);
	});
	it('décode les mots encodés, y compris un caractère coupé en deux', () => {
		expect(decodeWords('=?UTF-8?Q?Caf=C3=A9_noir?= ok')).toBe('Café noir ok');
		expect(decodeWords('=?utf-8?B?w4M=?= =?utf-8?B?w4M=?=')).toBe('ÃÃ');
		expect(decodeWords('=?utf-8?Q?=C3?= =?utf-8?Q?=A9?=')).toBe('é');
		expect(decodeWords('=?iso-8859-1?Q?=E9t=E9?=')).toBe('été');
		expect(decodeWords('=?inconnu?Q?abc?=')).toBe('abc');
	});
});

describe('adresses', () => {
	it('lit guillemets, commentaires, groupes et virgules encodées', () => {
		const a = parseAddresses(
			'"Doe, Jane" <jane@a.example>, bob@b.example (Bob), Equipe: c@c.example, d@d.example;'
		);
		expect(a.map((x) => [x.name, x.address])).toEqual([
			['Doe, Jane', 'jane@a.example'],
			['Bob', 'bob@b.example'],
			['', 'c@c.example'],
			['', 'd@d.example']
		]);
		expect(parseAddresses('=?utf-8?Q?A=2C_B?= <x@y.example>')).toHaveLength(1);
	});
	it('retient la dernière adresse entre chevrons, pas celle du nom', () => {
		expect(parseAddresses('"pdg@vrai.example" <x@faux.example>')[0]).toMatchObject({
			name: 'pdg@vrai.example',
			domain: 'faux.example'
		});
	});
});

describe('dates', () => {
	it('gère décalages, zones nommées et jour faux', () => {
		expect(parseDate('Tue, 15 Dec 2026 09:12:07 +0100 (CET)')).toMatchObject({
			epoch: Date.UTC(2026, 11, 15, 8, 12, 7),
			offset: 60,
			weekdayMismatch: false
		});
		expect(parseDate('Mon, 15 Dec 2026 09:12:07 -0800')?.weekdayMismatch).toBe(true);
		expect(parseDate('15 Dec 26 09:12 EST')?.epoch).toBe(Date.UTC(2026, 11, 15, 14, 12));
	});
	it('refuse les dates impossibles', () => {
		for (const d of [
			'',
			'hier',
			'31 Feb 2026 10:00:00 +0000',
			'10 Foo 2026 10:00:00',
			'1 Jan 2026 25:00:00'
		])
			expect(parseDate(d)).toBeNull();
	});
	it('formate les durées', () => {
		expect([0, 12_000, 184_000, -7_200_000, 90_000_000].map(formatDuration)).toEqual([
			'0 s',
			'12 s',
			'3 min 4 s',
			'−2 h',
			'1 d 1 h'
		]);
	});
});

describe('domaines', () => {
	it('trouve le domaine organisationnel', () => {
		expect(orgDomain('mail.exemple.co.uk')).toBe('exemple.co.uk');
		expect(orgDomain('a.onmicrosoft.com')).toBe('a.onmicrosoft.com');
		expect(orgDomain('192.0.2.1')).toBe('');
		expect(orgDomain(null)).toBe('');
	});
	it("classe l'alignement", () => {
		expect(alignment('a.fr', 'A.fr')).toBe('strict');
		expect(alignment('x.a.fr', 'a.fr')).toBe('relaxed');
		expect(alignment('a.fr', 'b.fr')).toBe('none');
		expect(alignment('', '')).toBe('none');
	});
	it('reconnaît les adresses IP', () => {
		expect(['1.2.3.4', '::1', '2001:db8::1', '::ffff:1.2.3.4'].every(isIp)).toBe(true);
		expect(['1.2.3.256', '1.2.3', 'a:b', '1::2::3', ':::', '12:30:45'].some(isIp)).toBe(false);
		expect(
			['10.1.1.1', '8.8.8.8', '203.0.113.1', '100.64.0.1', '::1', 'fd00::1', '172.32.0.1'].map(
				ipKind
			)
		).toEqual(['privée', 'public', 'documentation', 'partagée', 'locale', 'privée', 'public']);
	});
	it('décode le punycode et rapproche les sosies', () => {
		expect(toUnicode('xn--bcher-kva.example')).toBe('bücher.example');
		expect(toUnicode('xn--80ak6aa92e.com')).toBe('аррӏе.com');
		expect(skeleton('аррӏе')).toBe(skeleton('apple'));
		expect(skeleton('rnicros0ft')).toBe(skeleton('microsoft'));
		expect(editDistance('paypal', 'payapl')).toBe(1);
	});
});

describe('Received', () => {
	it('Postfix avec TLS', () => {
		expect(
			hop(
				'from smtp.a.example (mail.a.example [192.0.2.25]) (using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits)) by mx.b.example (Postfix) with ESMTPS id 4X for <p@b.example>; Tue, 15 Dec 2026 09:12:07 +0100'
			)
		).toMatchObject({
			helo: 'smtp.a.example',
			rdns: 'mail.a.example',
			ip: '192.0.2.25',
			by: 'mx.b.example',
			protocol: 'ESMTPS',
			id: '4X',
			for: 'p@b.example',
			tls: 'TLS 1.3',
			cipher: 'TLS_AES_256_GCM_SHA384',
			encryption: 'encrypted'
		});
	});
	it('Gmail', () => {
		expect(
			hop(
				'from mail-x.a.example (mail-x.a.example. [192.0.2.41]) by mx.google.com with ESMTPS id b1sor for <x@gmail.com> (version=TLS1_3 cipher=TLS_AES_128_GCM_SHA256 bits=128/128); Tue, 15 Dec 2026 00:12:07 -0800 (PST)'
			)
		).toMatchObject({
			rdns: 'mail-x.a.example',
			by: 'mx.google.com',
			tls: 'TLS 1.3',
			cipher: 'TLS_AES_128_GCM_SHA256'
		});
		expect(
			hop('by 2002:a05:6a10:9f0b with SMTP id z1; Tue, 15 Dec 2026 00:12:08 -0800')
		).toMatchObject({ helo: null, encryption: 'internal' });
	});
	it('Exchange en IPv6', () => {
		expect(
			hop(
				'from A.outlook.com (2001:db8:102:8c::11) by B.outlook.com (2001:db8::1) with Microsoft SMTP Server (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id 15.20.8272.12 via Frontend Transport; Mon, 21 Dec 2026 08:05:16 +0000'
			)
		).toMatchObject({
			helo: 'a.outlook.com',
			ip: '2001:db8:102:8c::11',
			by: 'b.outlook.com',
			protocol: 'Microsoft SMTP',
			tls: 'TLS 1.2',
			id: '15.20.8272.12'
		});
	});
	it('Exim et qmail', () => {
		expect(
			hop(
				'from [203.0.113.9] (helo=evil.example) by mx.b.example with esmtp (Exim 4.98) (envelope-from <a@b.example>) id 1abc; Tue, 15 Dec 2026 09:12:07 +0100'
			)
		).toMatchObject({
			helo: 'evil.example',
			ip: '203.0.113.9',
			id: '1abc',
			encryption: 'cleartext'
		});
		expect(
			hop(
				'from unknown (HELO pc) (203.0.113.8) by mx.b.example with SMTP; 15 Dec 2026 08:12:07 -0000'
			)
		).toMatchObject({ helo: 'pc', ip: '203.0.113.8', rdnsUnknown: true });
	});
	it('un horaire n’est pas pris pour une IPv6', () => {
		expect(findIp('12:30:45 [IPv6:2001:db8::5]')).toBe('2001:db8::5');
	});
	it("mesure les écarts, y compris négatifs, et place l'entrée", () => {
		const m = parseMessage(
			'Received: from in.b.example (in.b.example [10.0.0.1]) by box.b.example with ESMTP; Tue, 15 Dec 2026 10:00:10 +0000\n' +
				'Received: from x.a.example (x.a.example [192.0.2.1]) by in.b.example with ESMTP; Tue, 15 Dec 2026 10:00:00 +0000\n' +
				'Received: from faux.example (faux.example [192.0.2.2]) by x.a.example with ESMTP; Tue, 15 Dec 2026 11:00:00 +0000'
		);
		const r = buildRoute(m.headers);
		expect(r.hops.map((h) => h.delay)).toEqual([null, -3_600_000, 10_000]);
		expect(r.hops.map((h) => h.trusted)).toEqual([false, true, true]);
		expect(r).toMatchObject({ receiver: 'b.example', boundary: 2, edge: { ip: '192.0.2.1' } });
		// Déclarer a.example de confiance repousse la limite d'un saut.
		expect(buildRoute(m.headers, ['a.example']).edge?.ip).toBe('192.0.2.2');
	});
});

describe('Authentication-Results', () => {
	it('sans nom de serveur (Microsoft 365)', () => {
		const r = parseAuthResults(
			header(
				'Authentication-Results',
				'spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=a.example; dkim=none (message not signed) header.d=none;dmarc=bestguesspass action=none header.from=a.example;compauth=pass reason=109'
			)
		);
		expect(r.server).toBe('');
		expect(r.methods.map((m) => `${m.method}=${m.result}`)).toEqual([
			'spf=pass',
			'dkim=none',
			'dmarc=bestguesspass',
			'compauth=pass'
		]);
		expect(r.methods[3]!.reason).toBe('109');
	});
	it('ignore un point-virgule entre parenthèses ou guillemets', () => {
		const r = parseAuthResults(
			header(
				'Authentication-Results',
				'mx.b.example 1; spf=fail (a; dkim=pass) reason="x; y" smtp.mailfrom=a.example; none'
			)
		);
		expect(r.server).toBe('mx.b.example');
		expect(r.methods).toHaveLength(1);
		expect(r.methods[0]).toMatchObject({ result: 'fail', reason: 'x; y' });
	});
});

describe('robustesse', () => {
	const now = Date.UTC(2026, 11, 24);
	it("ne lève jamais d'exception sur une entrée quelconque", () => {
		fc.assert(
			fc.property(
				fc.oneof(fc.string({ unit: 'binary', maxLength: 400 }), fc.uint8Array({ maxLength: 400 })),
				(x) => {
					analyze(x, { now });
					return true;
				}
			),
			{ numRuns: 400 }
		);
		expect(true).toBe(true);
	});
	it('ni sur des champs connus au contenu hostile', () => {
		const names = [
			'Received',
			'From',
			'Date',
			'Authentication-Results',
			'DKIM-Signature',
			'ARC-Seal',
			'Received-SPF',
			'X-Forefront-Antispam-Report',
			'Subject',
			'Message-ID',
			'Content-Type',
			'Reply-To'
		];
		const bits = fc
			.array(
				fc.constantFrom(
					'from ',
					'by ',
					'(',
					')',
					'"',
					'<',
					'>',
					';',
					'=',
					'=?utf-8?B?',
					'?=',
					'@',
					'[1.2.3.4]',
					'xn--',
					':',
					',',
					'\\',
					'a.example',
					'i=1',
					'l=5',
					'\u202e',
					'%',
					'*0*'
				),
				{ maxLength: 40 }
			)
			.map((x) => x.join(''));
		fc.assert(
			fc.property(fc.array(fc.tuple(fc.constantFrom(...names), bits), { maxLength: 15 }), (h) => {
				analyze(h.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\ncorps', { now });
				return true;
			}),
			{ numRuns: 600 }
		);
		expect(true).toBe(true);
	});
	it('reste rapide sur des entrées conçues pour ralentir', () => {
		const long = 200_000;
		const start = performance.now();
		for (const v of [
			'a'.repeat(long),
			'('.repeat(long),
			'"'.repeat(long),
			'=?'.repeat(long / 2),
			'a.'.repeat(long / 2),
			' '.repeat(long) + 'x',
			'<'.repeat(long),
			'a@'.repeat(long / 2)
		])
			for (const k of [
				'From',
				'Received',
				'Authentication-Results',
				'Subject',
				'Date',
				'Reply-To',
				'Message-ID',
				'DKIM-Signature',
				'Content-Type'
			])
				analyze(`${k}: ${v}`, { now });
		expect(performance.now() - start).toBeLessThan(15_000);
	}, 60_000);
});
