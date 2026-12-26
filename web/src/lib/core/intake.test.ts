import { describe, expect, it } from 'vitest';
import { decodeText, looksRaw, whyEmpty } from './intake';
import { parseMessage } from './headers';
import { SAMPLES } from './samples';

const RAW = `Delivered-To: lea@a.example
Received: by 192.0.2.1 with SMTP id x1;
        Mon, 21 Sep 2015 14:38:03 -0700 (PDT)
Return-Path: <paul@b.example>
Received: from mx.b.example (mx.b.example. [192.0.2.9])
        by mx.a.example with ESMTPS id gx10
        (version=TLS1 cipher=ECDHE-RSA-RC4-SHA bits=128/128);
        Mon, 21 Sep 2015 14:38:03 -0700 (PDT)
Authentication-Results: mx.a.example;
       spf=pass smtp.mailfrom=paul@b.example;
       dmarc=pass (p=REJECT dis=NONE) header.from=b.example
DKIM-Signature: v=1; a=rsa-sha256; d=b.example; s=s1;
        h=From:To:Subject:Date;
        bh=eA==; b=eA==
From: "Paul" <paul@b.example>
Subject: Re: Projet
Date: Mon, 21 Sep 2015 21:37:45 GMT`;
const BODY = '\n\nBonjour\nFrom: faux@pirate.example\nReceived: from faux\n';

/** Noms et valeurs, blancs réduits : ce qui doit survivre à toute mise en page. */
const fields = (text: string) =>
	parseMessage(text).headers.map((h) => `${h.key}: ${h.value.replace(/\s+/g, ' ')}`);
const expected = fields(RAW);
const each = (f: (line: string, i: number) => string) => RAW.split('\n').map(f).join('\n');
const pairs = parseMessage(RAW).headers.map((h) => [h.name, h.value.replace(/\s+/g, ' ')] as const);

describe('texte collé', () => {
	it('source ordinaire : rien n’est adapté', () => {
		expect(expected).toHaveLength(9);
		expect(parseMessage(RAW + BODY).notes).toEqual([]);
		for (const s of SAMPLES) expect(parseMessage(s.raw).notes).toEqual([]);
	});

	it.each<[string, string]>([
		[
			'page web (GitHub Gist)',
			`Skip to content\nAll gists\nCreated 11 years ago • Report abuse\n\nCode\nClone this repository at &lt;script src=&quot;https://x.example/a.js&quot;&gt;\nemail.txt\n        \n${RAW}${BODY}@compte\nComment\n`
		],
		[
			'« Message d’origine » de Gmail',
			`Message d'origine\nMessage ID\t<1@b.example>\nCreated at:\tMon, 21 Sep\nFrom:\tPaul <paul@b.example>\nTo:\tlea@a.example\nSubject:\tRe: Projet\nSPF:\tPASS with IP 192.0.2.9\nDMARC:\t'PASS'\n\nDownload Original\n\nCopy to clipboard\n\n${RAW}${BODY}`
		],
		['résumé Gmail sans titre', `From: Paul <paul@b.example>\nSubject: x\nSPF: PASS\n\n${RAW}`],
		['phrase d’introduction collée', `Voici les en-têtes :\n${RAW}`],
		['bloc Markdown', `Bonjour,\n\n\`\`\`\n${RAW}\n\`\`\`\nmerci`],
		['citation', each((l) => `> ${l}`)],
		['citation double', each((l) => `>> ${l}`)],
		['barres', each((l) => `| ${l}`)],
		['numéros de ligne', each((l, i) => `${i + 1}\t${l}`)],
		['numéros à deux-points', each((l, i) => `${i + 1}: ${l}`)],
		['tout décalé', each((l) => `    ${l}`)],
		['espaces insécables', each((l) => l.replace(/^ +/, (x) => '\u00A0'.repeat(x.length)))],
		['retraits perdus', each((l) => l.trim())],
		['double interligne', RAW.replace(/\n/g, '\n\n')],
		['double interligne avec corps', `${RAW.replace(/\n/g, '\n\n')}\n\n\n\nFrom: corps`],
		['ligne vide entre les champs', RAW.replace(/\n(?! )/g, '\n\n')],
		['CRLF', RAW.replace(/\n/g, '\r\n')],
		['HTML échappé', RAW.replace(/</g, '&lt;').replace(/>/g, '&gt;')],
		['chaîne JSON', JSON.stringify(RAW)],
		['chaîne échappée sans guillemets', RAW.replace(/\n/g, '\\r\\n')],
		[
			'API Gmail',
			JSON.stringify({ payload: { headers: pairs.map(([name, value]) => ({ name, value })) } })
		],
		[
			'Microsoft Graph',
			JSON.stringify(
				{ internetMessageHeaders: pairs.map(([name, value]) => ({ name, value })) },
				null,
				2
			)
		],
		['tableau', `Header\tValue\n${pairs.map(([n, v]) => `${n}\t${v}`).join('\n')}`],
		['tableau numéroté', pairs.map(([n, v], i) => `${i + 1}\t${n}\t${v}`).join('\n')],
		['nom et valeur sur deux lignes', pairs.map(([n, v]) => `${n}\n${v}`).join('\n')],
		['valeur sous « nom : »', pairs.map(([n, v]) => `${n}:\n${v}`).join('\n')]
	])('%s', (_, text) => {
		expect(fields(text)).toEqual(expected);
	});

	it('annonce ce qui a été adapté', () => {
		expect(parseMessage(`Bonjour\n\n${RAW}`).notes).toEqual(['1 line skipped before the headers.']);
	});

	it('ne va jamais chercher des en-têtes dans le corps d’un message', () => {
		const m = parseMessage(`Subject: x\n\nTexte\n\n${RAW}`);
		expect(m.headers.map((h) => h.key)).toEqual(['subject']);
		const list = parseMessage(
			`From: a@b.example\nSubject: x\n\nReceived: from faux\n\nTo: x\n\nDate: y\n\nCc: z`
		);
		expect(list.headers).toHaveLength(2);
	});

	it('codes Microsoft et IPv6 en début de ligne restent dans leur champ', () => {
		const m = parseMessage(
			'X-Forefront-Antispam-Report: CIP:192.0.2.1;CTRY:FR;\nSFV:NSPM;H:x;\nReceived: from x\n2001:db8::1 by y\nSubject: z'
		);
		expect(m.headers.map((h) => h.key)).toEqual([
			'x-forefront-antispam-report',
			'received',
			'subject'
		]);
	});

	it('explique un collage sans en-têtes', () => {
		expect(whyEmpty('bonjour')).toMatch(/No field recognised/);
		expect(whyEmpty('De : Paul\nEnvoyé : lundi\nÀ : Léa\nObjet : x')).toMatch(/forwarded/);
		expect(whyEmpty(RAW)).toBeNull();
		expect(whyEmpty('X-Interne: 1')).toBeNull();
	});

	it('fichiers : octets gardés si le message est brut, texte sinon', () => {
		const bytes = (s: string) => new TextEncoder().encode(s);
		expect(looksRaw(bytes(RAW))).toBe(true);
		expect(looksRaw(bytes(`From x@y Mon\n${RAW}`))).toBe(true);
		expect(looksRaw(bytes(`Skip to content\n\n${RAW}`))).toBe(false);
		const utf16 = new Uint8Array([0xff, 0xfe, ...[...RAW].flatMap((c) => [c.charCodeAt(0), 0])]);
		expect(looksRaw(utf16)).toBe(false);
		expect(fields(decodeText(utf16))).toEqual(expected);
	});

	it('reste rapide sur un très grand texte', () => {
		const start = performance.now();
		for (const x of ['a\n\n', 'a: b\n\n', '> \n', '&lt;', '\\n', 'From\n', '[{'])
			parseMessage(x.repeat(200_000));
		expect(performance.now() - start).toBeLessThan(15_000);
	}, 30_000);
});
