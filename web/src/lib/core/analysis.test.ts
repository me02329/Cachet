import { afterEach, describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import { param, readContent } from './content';
import { compare, defang, extractIocs, toCsv, toJson, toMarkdown } from './extract';
import { parseMessage } from './headers';
import { explain, lexicon, searchLexicon } from './lexicon';
import { compauthReason, parseForefront } from './microsoft';
import { i18n } from '#lib/i18n.svelte.ts';
import { SAMPLES } from './samples';
import { summarize } from './summary';

const now = Date.UTC(2026, 11, 24);
const sample = (id: string) => analyze(SAMPLES.find((s) => s.id === id)!.raw, { now });
const ids = (a: ReturnType<typeof analyze>) => a.findings.map((f) => f.id);
const serious = (a: ReturnType<typeof analyze>) =>
	a.findings.filter((f) => ['critical', 'high'].includes(f.severity)).map((f) => f.id);

/** Message minimal bien reçu, à surcharger. */
const mail = (over: { ar?: string; from?: string; extra?: string; helo?: string; low?: string }) =>
	`Received: from ${over.helo ?? 'out.a.example (out.a.example [192.0.2.9])'} by mx.b.example with ESMTPS id 1; Tue, 15 Dec 2026 09:00:05 +0000
${over.low ?? ''}From: ${over.from ?? 'Ana <ana@a.example>'}
To: bob@b.example
Subject: Bonjour
Date: Tue, 15 Dec 2026 09:00:00 +0000
Message-ID: <1@a.example>
${over.extra ?? ''}`.replace(
		/^/,
		over.ar ? `Authentication-Results: mx.b.example; ${over.ar}\n` : ''
	);
const PASS =
	'spf=pass smtp.mailfrom=a.example; dkim=pass header.d=a.example; dmarc=pass header.from=a.example';

describe('exemples', () => {
	it('message normal : rien à signaler', () => {
		const a = sample('direct');
		expect(a.findings).toEqual([]);
		expect(a.verdict.level).toBe('none');
		expect(a.auth).toMatchObject({ trust: 'trusted', computed: 'pass' });
	});
	it('faux fournisseur', () => {
		const a = sample('spoof');
		expect(a.verdict.level).toBe('critical');
		expect(ids(a)).toEqual(
			expect.arrayContaining([
				'dmarc-fail',
				'name-address',
				'reply-to',
				'date-weekday',
				'php',
				'fake-reply',
				'no-rdns',
				'link-text',
				'file-exec',
				'file-disguise'
			])
		);
		expect(a.sourceIp).toBe('203.0.113.45');
	});
	it('un sosie qui réussit tous les contrôles reste signalé', () => {
		const a = sample('lookalike');
		expect(a.auth.dmarc?.result).toBe('pass');
		expect(a.verdict.level).toBe('critical');
		expect(serious(a)).toEqual(['lookalike']);
	});
	it("lettre d'information et Microsoft 365 : aucun signe sérieux", () => {
		expect(serious(sample('newsletter'))).toEqual([]);
		const m = sample('m365');
		expect(serious(m)).toEqual([]);
		expect(m.auth).toMatchObject({
			trust: 'trusted',
			server: '',
			compauth: { result: 'pass', reason: '109' }
		});
		expect(ids(m)).toContain('ms-skip');
	});
	it('liste de diffusion : échec atténué et expliqué', () => {
		const a = sample('liste');
		expect(serious(a)).toEqual([]);
		expect(a.findings.find((f) => f.id === 'dmarc-fail')?.severity).toBe('medium');
		expect(a.auth.arc).toHaveLength(1);
	});
	it('résultats forgés : écartés et dénoncés', () => {
		const a = sample('forge');
		expect(a.auth.dkim.some((d) => d.domain === 'paypal.com')).toBe(false);
		expect(a.auth.unverifiable).toHaveLength(1);
		expect(serious(a)).toContain('auth-forged');
		expect(a.auth.computed).toBe('fail');
	});
});

describe('limite de confiance', () => {
	it("résultat sous l'entrée : à confirmer, sauf chez Google", () => {
		const low = `Authentication-Results: mx.b.example; ${PASS}\n`;
		expect(analyze(mail({ low }), { now }).auth.trust).toBe('unconfirmed');
		expect(
			analyze(mail({ low }).replaceAll('mx.b.example', 'mx.google.com'), { now }).auth.trust
		).toBe('trusted');
	});
	it('résultat annoncé par un serveur sans rapport : à confirmer, sauf déclaration', () => {
		const raw = mail({}).replace(/^/, `Authentication-Results: passerelle.example; ${PASS}\n`);
		expect(analyze(raw, { now }).auth.trust).toBe('unconfirmed');
		expect(analyze(raw, { now, trusted: ['passerelle.example'] }).auth.trust).toBe('trusted');
	});
	it('sans authentification : non évaluable, jamais rassurant', () => {
		const a = analyze(mail({}), { now });
		expect(a.verdict.level).toBe('unverifiable');
	});
	it('un HELO flatteur sans DNS inverse ne passe pas pour interne', () => {
		const a = analyze(mail({ helo: 'mx.b.example (unknown [203.0.113.5])' }), { now });
		expect(a.route.edge?.ip).toBe('203.0.113.5');
	});
});

describe('règles', () => {
	const cases: [string, Parameters<typeof mail>[0]][] = [
		['from-multiple', { ar: PASS, extra: 'From: autre@c.example\n' }],
		['duplicate', { ar: PASS, extra: 'Subject: deux\n' }],
		['name-brand', { ar: PASS, from: 'Support Microsoft <a@a.example>' }],
		['lookalike', { ar: PASS, from: 'x <a@rnicrosoft.com>' }],
		['idn', { ar: PASS, from: 'x <a@xn--bcher-kva.example>' }],
		['reply-to', { ar: PASS, extra: 'Reply-To: x@gmail.com\n' }],
		[
			'dkim-length',
			{
				ar: PASS,
				extra: 'DKIM-Signature: v=1; a=rsa-sha256; d=a.example; s=s; h=from; l=10; bh=x; b=y\n'
			}
		],
		[
			'dkim-nofrom',
			{ ar: PASS, extra: 'DKIM-Signature: v=1; a=rsa-sha256; d=a.example; s=s; h=to; bh=x; b=y\n' }
		],
		[
			'dkim-sha1',
			{ ar: PASS, extra: 'DKIM-Signature: v=1; a=rsa-sha1; d=a.example; s=s; h=from; bh=x; b=y\n' }
		],
		[
			'dkim-expired',
			{
				ar: PASS,
				extra:
					'DKIM-Signature: v=1; a=rsa-sha256; d=a.example; s=s; h=from; x=1700000000; bh=x; b=y\n'
			}
		],
		[
			'dmarc-mismatch',
			{ ar: 'spf=fail smtp.mailfrom=a.example; dmarc=pass header.from=a.example' }
		],
		['unaligned', { ar: 'spf=pass smtp.mailfrom=autre.example' }],
		['auth-error', { ar: 'spf=temperror smtp.mailfrom=a.example' }],
		['hidden-chars', { ar: PASS, from: 'An\u202Ea <ana@a.example>' }],
		['helo-odd', { ar: PASS, helo: 'localhost (unknown [203.0.113.5])' }],
		['phish-tool', { ar: PASS, extra: 'X-Gophish-Contact: x\n' }],
		['spam-flag', { ar: PASS, extra: 'X-Spam-Flag: YES\n' }],
		['compauth', { ar: 'spf=none; compauth=fail reason=001' }],
		['self', { ar: PASS, from: 'bob@b.example' }]
	];
	it.each(cases)('%s', (id, over) => {
		expect(ids(analyze(mail(over), { now }))).toContain(id);
	});
	it('ne se déclenche pas sur un message sain, ni sur les vrais domaines de marque', () => {
		expect(ids(analyze(mail({ ar: PASS }), { now }))).toEqual([]);
		const real = mail({ from: 'Microsoft <no-reply@microsoft.com>' });
		expect(
			ids(analyze(real, { now })).filter((x) => ['name-brand', 'lookalike'].includes(x))
		).toEqual([]);
	});
	it("signale le sosie d'un domaine surveillé", () => {
		expect(
			ids(
				analyze(mail({ ar: PASS, from: 'x@acme-c0rp.example' }), {
					now,
					watched: ['acme-corp.example']
				})
			)
		).toContain('lookalike');
	});
	it('chaque preuve renvoie à un champ existant', () => {
		for (const s of SAMPLES) {
			const a = analyze(s.raw, { now });
			for (const f of a.findings)
				for (const e of f.evidence)
					expect(e.header === null || a.message.headers[e.header]).toBeTruthy();
		}
		expect.assertions(
			SAMPLES.reduce(
				(n, s) => n + analyze(s.raw, { now }).findings.reduce((k, f) => k + f.evidence.length, 0),
				0
			)
		);
	});
});

describe('contenu', () => {
	const read = (raw: string) => readContent(parseMessage(raw))!;
	it('décode quoted-printable, entités et repère les pièges', () => {
		const c = read(
			'Content-Type: text/html\nContent-Transfer-Encoding: quoted-printable\n\n<a href=3D"http://paypal.com@203.0.113.4/x&amp;y=3D1">pay=\npal.com</a><form action=3D"/x"><img src=3D\'https://t.example/p\'>'
		);
		expect(c.links[0]).toMatchObject({
			host: '203.0.113.4',
			shown: 'paypal.com',
			userinfo: true,
			href: 'http://paypal.com@203.0.113.4/x&y=1'
		});
		expect(c).toMatchObject({ forms: true, remoteImages: ['t.example'] });
	});
	it('parcourt les parties imbriquées', () => {
		const c = read(
			'Content-Type: multipart/mixed; boundary=a\n\n--a\nContent-Type: multipart/alternative; boundary="b"\n\n--b\n\nvoir https://x.example/1.\n--b--\n--a\nContent-Type: application/pdf; name*=utf-8\'\'r%C3%A9sum%C3%A9.pdf\nContent-Transfer-Encoding: base64\n\nQUJD\n--a--\n'
		);
		expect(c.links.map((l) => l.href)).toEqual(['https://x.example/1']);
		expect(c.attachments).toMatchObject([{ name: 'résumé.pdf', risk: '', disguised: false }]);
		expect(new TextDecoder().decode(c.attachments[0]!.bytes)).toBe('ABC');
	});
	it('lit les paramètres en morceaux', () => {
		expect(param('attachment; filename*0="fac"; filename*1="ture.pdf.exe"', 'filename')).toBe(
			'facture.pdf.exe'
		);
	});
});

describe('exports', () => {
	it('neutralise les indicateurs et distingue constaté et déclaré', () => {
		expect(defang('https://a.b/x')).toBe('hxxps://a[.]b/x');
		const i = extractIocs(sample('spoof'));
		expect(i.find((x) => x.value === '203.0.113.45')?.declared).toBe(false);
		expect(i.some((x) => x.value === '10.20.0.12' || x.value === '127.0.0.1')).toBe(false);
		expect(i.some((x) => x.type === 'URL')).toBe(true);
	});
	it('CSV : une formule ne peut pas s’exécuter', () => {
		expect(
			toCsv([{ type: 'Domain', value: '=cmd|"x"', source: '@x', declared: true, header: null }])
		).toContain(`"'=cmd|""x""","'@x"`);
	});
	it('rapport et JSON valides pour chaque exemple', () => {
		for (const s of SAMPLES) {
			const a = analyze(s.raw, { now });
			expect(toMarkdown(a)).toContain(a.verdict.title);
			expect(JSON.parse(toJson(a)).headers).toHaveLength(a.message.headers.length);
			expect(summarize(a).length).toBeGreaterThan(2);
		}
	});
	it('compare deux messages', () => {
		const rows = compare(sample('direct'), sample('spoof'));
		expect(rows.find((r) => r.label === 'DMARC')).toMatchObject({
			left: 'pass',
			right: 'fail',
			same: false
		});
		expect(compare(sample('direct'), sample('direct')).every((r) => r.same)).toBe(true);
	});
});

describe('lexique et Microsoft', () => {
	it('explique chaque champ des exemples, sans identifiant en double', () => {
		const names = new Set(SAMPLES.flatMap((s) => parseMessage(s.raw).headers.map((h) => h.name)));
		expect([...names].filter((x) => !explain(x).id)).toEqual([]);
		expect(new Set(lexicon().map((e) => e.id)).size).toBe(lexicon().length);
	});
	it('préfixe le plus précis, repli sur les champs particuliers', () => {
		expect(explain('X-MS-Exchange-Organization-Foo').title).toBe('X-MS-Exchange-Organization-*');
		expect(explain('X-MS-Exchange-Bar').title).toBe('X-MS-Exchange-*');
		expect(explain('X-Zorglub').title).toBe('Custom field');
		expect(explain('Zorglub').title).toBe('Unknown field');
	});
	it('cherche sans accents, titre exact en premier', () => {
		expect(searchLexicon('received')[0]?.title).toBe('Received');
		expect(searchLexicon('hash').length).toBeGreaterThan(0);
		expect(searchLexicon('zzzz')).toEqual([]);
	});
	it('décode les codes Defender', () => {
		const h = parseMessage(
			'X-Forefront-Antispam-Report: CIP:2001:db8::1;CAT:PHSH;SFV:SKN;SCL:9;SRV:;XYZ:1'
		).headers[0]!;
		const f = parseForefront(h);
		expect(f.map((x) => [x.key, x.tone])).toEqual([
			['CIP', 'neutral'],
			['CAT', 'bad'],
			['SFV', 'warn'],
			['SCL', 'bad']
		]);
		expect(f[0]!.value).toBe('2001:db8::1');
		expect(compauthReason('703')).toContain('history');
	});
});

describe('deux langues', () => {
	afterEach(() => {
		i18n.locale = 'en';
	});
	const texts = () =>
		SAMPLES.map((s) => {
			const a = analyze(s.raw, { now });
			return [toMarkdown(a), JSON.stringify(a.microsoft)].join('\n');
		}).join('\n') +
		lexicon()
			.map((e) => `${e.title} ${e.text} ${e.check}`)
			.join('\n');
	it('anglais : aucun mot français', () => {
		expect(texts().match(/[àâçèéêëîôùû«»]|\b(le|les|des|une|est|dans|avec)\b.*/gi)).toBeNull();
	});
	it('français : textes traduits, codes inchangés', () => {
		const en = sample('spoof');
		i18n.locale = 'fr';
		const fr = sample('spoof');
		expect(fr.verdict.title).toBe("Signes forts d'usurpation");
		expect(explain('Received').text).toContain('Tampon');
		expect(fr.findings.map((f) => [f.id, f.severity, f.category])).toEqual(
			en.findings.map((f) => [f.id, f.severity, f.category])
		);
		const titles = new Set(en.findings.map((f) => f.title));
		expect(fr.findings.filter((f) => titles.has(f.title))).toEqual([]);
	});
});
