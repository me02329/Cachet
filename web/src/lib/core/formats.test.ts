/** Formats rencontrés dans des corpus publics : chaque cas a d'abord échoué sur un vrai message. */
import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import { readContent } from './content';
import { parseDate } from './date';
import { parseMessage, type Header } from './headers';
import { splitMessages, whyEmpty } from './intake';
import { findPgp } from './protection';
import { parseReceived } from './received';
import { summarize } from './summary';

const bytes = (s: string) => new TextEncoder().encode(s);
const content = (raw: string) => readContent(parseMessage(bytes(raw)))!;
const armor = (kind: string, data: number[]) =>
	`-----BEGIN PGP ${kind}-----\nVersion: X\n\n${btoa(String.fromCharCode(...data))}\n=AAAA\n-----END PGP ${kind}-----`;
const KEY = [0xa1, 0xb2, 0xc3, 0xd4, 0xe5, 0xf6, 0x07, 0x18];
/** Signature v4 : date signée, identifiant de clé non signé. */
const V4 = [4, 0, 1, 8, 0, 6, 5, 2, 0x66, 0x34, 0x9f, 0x59, 0, 10, 9, 16, ...KEY, 0, 0];
const SIGNATURE = armor('SIGNATURE', [0xc2, V4.length, ...V4]);
const MESSAGE = armor('MESSAGE', [0xc1, 12, 3, ...KEY, 1, 0, 0]);

describe('PGP et S/MIME', () => {
	it('lit la clé et la date d’une signature, la clé d’un destinataire', () => {
		expect(findPgp(SIGNATURE)).toEqual([
			{ format: 'PGP', what: 'signed', keys: ['A1B2C3D4E5F60718'], date: 0x66349f59 * 1000 }
		]);
		expect(findPgp(MESSAGE)).toMatchObject([{ what: 'encrypted', keys: ['A1B2C3D4E5F60718'] }]);
	});
	it('un bloc abîmé ou tronqué reste signalé', () => {
		expect(findPgp('-----BEGIN PGP MESSAGE-----\n\n%%%')).toHaveLength(1);
		expect(findPgp(armor('SIGNATURE', [0xc2, 200, 4, 0, 1, 8, 255]))).toHaveLength(1);
	});
	it('message signé : la signature n’est pas une pièce jointe inconnue', () => {
		const c = content(
			`Content-Type: multipart/signed; boundary=b\n\n--b\n\nBonjour https://a.example/x\n--b\nContent-Type: application/pgp-signature\n\n${SIGNATURE}\n--b--\n`
		);
		expect(c.protection).toHaveLength(1);
		expect(c.attachments).toEqual([]);
		expect(c.links).toHaveLength(1);
	});
	it('contenu chiffré : le constat dit ce qui n’a pas pu être lu', () => {
		const a = analyze(bytes(`From: a@b.example\nSubject: x\n\n${MESSAGE}\n`));
		expect(a.findings.map((f) => f.id)).toContain('encrypted');
		const s = content('Content-Type: application/pkcs7-mime; smime-type=enveloped-data\n\nAAAA');
		expect(s.protection).toMatchObject([{ format: 'S/MIME', what: 'encrypted' }]);
	});
	describe('« Voir les en-têtes » de Proton : en-têtes, « \\n\\r », bloc chiffré', () => {
		const head = (type: string, how: string) =>
			`Received: from mx.a.example (mx.a.example [192.0.2.25]) by mailin.protonmail.ch; Thu, 17 Dec 2026 10:00:00 +0000\nFrom: a@a.example\nSubject: x\n${type}X-Pm-Content-Encryption: ${how}\nX-Pm-Spam-Action: inbox`;
		const types = {
			simple: 'Content-Type: text/html\n',
			multipart: 'Content-Type: multipart/mixed;boundary=---------------------abc\n',
			base64: 'Content-Type: text/html\nContent-Transfer-Encoding: base64\n'
		};
		const joints = { proton: '\n\r', vide: '\n\n', 'vide et proton': '\n\n\r', aucun: '\n' };
		for (const [type, field] of Object.entries(types))
			for (const [joint, sep] of Object.entries(joints))
				it(`${type}, séparateur ${joint}`, () => {
					const cut = MESSAGE.slice(0, 60);
					for (const block of [MESSAGE, cut, '-----BEGIN PGP MESSAGE-----']) {
						const raw = head(field, 'on-delivery') + sep + block;
						for (const input of [raw, bytes(raw), raw.replace(/\r?\n(?!\r)/g, '\r\n')]) {
							const a = analyze(input);
							expect(a.message.headers.at(-1)!.value).toBe('inbox');
							expect(a.message.junk).toEqual([]);
							expect(a.content!.protection).toMatchObject([{ what: 'encrypted' }]);
							expect(a.content!.attachments).toEqual([]);
							const f = a.findings.find((x) => x.id === 'encrypted')!;
							expect(f.why).toContain('says nothing about the sender');
						}
					}
				});
		it('dit quand le message était chiffré dès le départ', () => {
			const a = analyze(`${head(types.multipart, 'end-to-end')}\n\r${MESSAGE}`);
			expect(a.findings.find((f) => f.id === 'encrypted')!.why).toContain('already encrypted');
			expect(summarize(a).join(' ')).toContain('were not examined');
		});
		it('ne croit pas le champ si Proton n’a pas reçu le message', () => {
			const raw = head('', 'end-to-end').replace('mailin.protonmail.ch', 'mx.b.example');
			const f = analyze(`${raw}\n\n${MESSAGE}`).findings.find((x) => x.id === 'encrypted')!;
			expect(f.title).toBe('Encrypted content (PGP)');
		});
	});
	it('un faux bloc PGP ne cache pas les liens du message', () => {
		const c = content(
			`Content-Type: multipart/mixed; boundary=b\n\n${MESSAGE}\n--b\nContent-Type: text/plain\n\nhttps://a.example/x\n--b--\n`
		);
		expect(c.links).toHaveLength(1);
	});
	it('un bloc PGP seul donne une explication', () => {
		expect(whyEmpty(MESSAGE)).toContain('PGP block');
	});
});

describe('courriels et fichiers joints', () => {
	it('courriel joint : proposé à part, ses liens ne sont pas ceux du message', () => {
		const c = content(
			'Content-Type: multipart/mixed; boundary=b\n\n--b\n\nVoici\n--b\nContent-Type: message/rfc822\n\nSubject: =?utf-8?q?Colis_bloqu=C3=A9?=\n\nhttps://piege.example\n--b--\n'
		);
		expect(c.attachments).toMatchObject([{ name: 'Colis bloqué', message: true }]);
		expect(c.links).toEqual([]);
	});
	it('fichier uuencode dans le texte', () => {
		const c = content('Subject: x\n\nbegin 644 a.exe\n#0V%T\n`\nend\n');
		expect(c.attachments).toMatchObject([{ name: 'a.exe', risk: 'executable' }]);
		expect([...c.attachments[0]!.bytes]).toEqual([67, 97, 116]);
	});
	it('archive mbox : un message par élément, le « From » du texte ne coupe pas', () => {
		const one = (n: number) =>
			`From a@b.example Tue May  7 10:00:0${n} 2024\nSubject: ${n}\n\nBonjour\n\nFrom here we go\n\n`;
		const list = splitMessages(bytes(one(1) + one(2) + one(3)));
		expect(list.map((b) => parseMessage(b).headers[0]!.value)).toEqual(['1', '2', '3']);
		expect(
			splitMessages(bytes('Subject: x\n\nFrom a Tue May  7 10:00:00 2024\nA: b'))
		).toHaveLength(1);
	});
	it('fichier .emlx d’Apple Mail', () => {
		const mail = 'Subject: x\n\ncorps\n';
		const [m] = splitMessages(bytes(`${mail.length}\n${mail}<?xml version="1.0"?><plist/>`));
		expect(new TextDecoder().decode(m)).toBe(mail);
	});
});

describe('en-têtes de serveurs variés', () => {
	const received = (value: string) => parseReceived({ value } as Header);
	it.each([
		['2026-04-07 12:16:06.066515675 +0000 UTC m=+659936.5', Date.UTC(2026, 3, 7, 12, 16, 6)],
		['Wed Aug 28 10:45:49 2002 +0100', Date.UTC(2002, 7, 28, 9, 45, 49)],
		['2024-05-03T08:05:31+02:00', Date.UTC(2024, 4, 3, 6, 5, 31)],
		['2024-05-03T08:05:31Z', Date.UTC(2024, 4, 3, 8, 5, 31)]
	])('date %s', (text, epoch) => {
		expect(parseDate(text)?.epoch).toBe(epoch);
	});
	it('SendGrid : date sans point-virgule', () => {
		const h = received(
			'from NzUw (unknown)\tby geopod-31 (SG) with HTTP\tid nvU\tTue, 04 Jul 2023 09:25:21.697 +0000 (UTC)'
		);
		expect(h).toMatchObject({ by: 'geopod-31', id: 'nvU' });
		expect(h.date?.epoch).toBe(Date.UTC(2023, 6, 4, 9, 25, 21));
	});
	it('Sendmail : dépôt local entre parenthèses', () => {
		expect(
			received(
				'(from root@localhost) by mail.a.example (8.17/Submit) id 55P; Thu, 26 Jun 2025 02:33:25 +0800'
			)
		).toMatchObject({ helo: 'localhost', by: 'mail.a.example' });
	});
	it('accents non encodés, hors UTF-8', () => {
		const raw = Uint8Array.from('Subject: Réunion\nX: 1\n\n', (c) => c.charCodeAt(0));
		expect(parseMessage(raw).headers[0]!.decoded).toBe('Réunion');
	});
	it('citations du corps gardées quand la source est collée telle quelle', () => {
		const m = parseMessage(`From: a@b.example\nTo: c@d.example\n\n${'> cité\n'.repeat(20)}`);
		expect(m.notes).toEqual([]);
		expect(new TextDecoder().decode(m.body!)).toContain('> cité');
	});
});

describe('nouveaux signes', () => {
	const ids = (raw: string) => analyze(raw).findings.map((f) => `${f.id}:${f.severity}`);
	const outside =
		'Received: from x.example (x.example [203.0.113.9]) by mx.a.example; Tue, 7 May 2024 10:00:00 +0000\n';
	it('domaine expéditeur impossible ou en fausses lettres', () => {
		expect(ids(`${outside}From: C <contato@correios>`)).toContain('from-domain:high');
		expect(ids('From: root <root@serveur>\nSubject: cron')).toContain('from-domain:low');
		expect(ids('From: L <a@𝗹𝗮𝗻𝗱𝗮𝗹.𝗻𝗹>')).toContain('from-domain:high');
		expect(ids('From: L <a@société.example>').join()).not.toContain('from-domain');
	});
	it('lien vers un hébergement public', () => {
		expect(ids('From: a@b.example\n\nhttps://x-1.us-central1.run.app/a')).toContain(
			'link-hosting:medium'
		);
		expect(ids('From: a@b.example\n\nhttps://b.example/run.app').join()).not.toContain(
			'link-hosting'
		);
	});
	it('usages courants : « via GitHub » sur une liste, vrai compte mail.com', () => {
		const list = ids('List-Id: <dev.a.example>\nFrom: "Ana (via GitHub)" <git@a.example>');
		expect(list).toContain('name-brand:low');
		expect(ids('From: a@mail.com').join()).not.toContain('lookalike');
	});
});
