import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseDkim } from './authres';
import { canonicalBody, canonicalHeader, checkBody, checkSignature, signedData } from './dkim';
import { discoverDmarc, evaluateSpf, inCidr, type Resolver } from './dns';
import { all, parseMessage } from './headers';
import { headersFromMsg, isMsg } from './msg';

const bytes = (s: string) => new TextEncoder().encode(s);

/** Signe un message comme le ferait un serveur, puis renvoie ses octets et l'enregistrement DNS. */
function signed(kind: 'rsa' | 'ed25519', c: string, tamper = (s: string) => s) {
	const { privateKey, publicKey } =
		kind === 'rsa'
			? generateKeyPairSync('rsa', { modulusLength: 2048 })
			: generateKeyPairSync('ed25519');
	const body = 'Bonjour  Paul, \r\n\r\nÀ bientôt.\r\n\r\n\r\n';
	const bh = createHash('sha256')
		.update(canonicalBody(bytes(body), c.split('/')[1]!), 'latin1')
		.digest('base64');
	const head = 'From: Ana  <ana@a.example>\r\nSubject: Un\r\n  sujet\r\nTo: x@b.example\r\n';
	const field = `DKIM-Signature: v=1; a=${kind}-sha256; c=${c}; d=a.example; s=k;\r\n\th=from:subject:subject:to; bh=${bh};\r\n\tb=`;
	const draft = parseMessage(bytes(`${field}\r\n${head}\r\n${body}`));
	const data = Buffer.from(signedData(draft.headers, parseDkim(all(draft, 'dkim-signature')[0]!)));
	const b =
		kind === 'rsa'
			? sign('sha256', data, privateKey)
			: sign(null, createHash('sha256').update(data).digest(), privateKey);
	const der = publicKey.export({ type: 'spki', format: 'der' });
	const record = `v=DKIM1; k=${kind}; p=${(kind === 'rsa' ? der : der.subarray(-32)).toString('base64')}`;
	const message = parseMessage(
		bytes(tamper(`${field}${b.toString('base64')}\r\n${head}\r\n${body}`))
	);
	return { message, record, sig: parseDkim(all(message, 'dkim-signature')[0]!) };
}

describe('DKIM', () => {
	it('exemples de canonisation de la RFC 6376', () => {
		const body = bytes(' C \r\nD \t E\r\n\r\n\r\n');
		expect(canonicalBody(body, 'relaxed')).toBe(' C\r\nD E\r\n');
		expect(canonicalBody(body, 'simple')).toBe(' C \r\nD \t E\r\n');
		expect(canonicalHeader('A: X', 'relaxed')).toBe('a:X');
		expect(canonicalHeader('B : Y\t\r\n\tZ  ', 'relaxed')).toBe('b:Y Z');
		expect(canonicalBody(bytes(''), 'simple')).toBe('\r\n');
		expect(canonicalBody(bytes(''), 'relaxed')).toBe('');
	});
	it.each([
		['rsa', 'relaxed/relaxed'],
		['rsa', 'simple/simple'],
		['ed25519', 'relaxed/simple']
	] as const)('vérifie une vraie signature %s %s', async (kind, c) => {
		const { message, record, sig } = signed(kind, c);
		expect((await checkBody(message, sig)).state).toBe('ok');
		expect((await checkSignature(message.headers, sig, record)).state).toBe('valid');
	});
	it('détecte un corps ou un en-tête modifié', async () => {
		const b = signed('rsa', 'relaxed/relaxed', (s) => s.replace('Bonjour', 'Virement'));
		expect((await checkBody(b.message, b.sig)).state).toBe('different');
		expect((await checkSignature(b.message.headers, b.sig, b.record)).state).toBe('valid');
		const h = signed('rsa', 'relaxed/relaxed', (s) => s.replace('ana@a', 'eva@a'));
		expect((await checkSignature(h.message.headers, h.sig, h.record)).state).toBe('invalid');
		// « subject » est signé deux fois : un second Subject ajouté casse la signature.
		const d = signed('rsa', 'relaxed/relaxed', (s) => s.replace('To:', 'Subject: ajout\r\nTo:'));
		expect((await checkSignature(d.message.headers, d.sig, d.record)).state).toBe('invalid');
	});
	it('clé révoquée, illisible, ou message collé', async () => {
		const { message, sig } = signed('rsa', 'relaxed/relaxed');
		expect((await checkSignature(message.headers, sig, 'v=DKIM1; p=')).state).toBe('unverifiable');
		expect((await checkSignature(message.headers, sig, 'v=DKIM1; p=AAAA')).state).toBe(
			'unverifiable'
		);
		expect((await checkBody(parseMessage('A: b\n\ncorps'), sig)).state).toBe('unverifiable');
	});
});

const zone =
	(z: Record<string, string[]>): Resolver =>
	async (name, type) => {
		if (name === 'panne.example') throw new Error('DNS');
		return z[`${type} ${name}`] ?? [];
	};

describe('SPF', () => {
	const z = zone({
		'TXT a.example': ['autre', 'v=spf1 ip4:192.0.2.0/24 ip6:2001:db8::/32 include:p.example -all'],
		'TXT p.example': ['v=spf1 a:h.example/28 mx ?all'],
		'A h.example': ['198.51.100.17'],
		'MX p.example': ['10 m.example'],
		'A m.example': ['203.0.113.7'],
		'TXT r.example': ['v=spf1 redirect=a.example'],
		'TXT boucle.example': ['v=spf1 include:boucle.example -all'],
		'TXT deux.example': ['v=spf1 -all', 'v=spf1 +all'],
		'TXT faux.example': ['v=spf1 ipv4:1.2.3.4 -all'],
		'TXT vide.example': ['v=spf1 include:absent.example ~all'],
		'TXT macro.example': ['v=spf1 exists:%{ir}.%{l}.ok.example ~all'],
		'A 4.2.0.192.ana.ok.example': ['127.0.0.2']
	});
	it.each([
		['192.0.2.4', 'a.example', 'pass'],
		['2001:db8::9', 'a.example', 'pass'],
		['198.51.100.20', 'a.example', 'pass'],
		['203.0.113.7', 'a.example', 'pass'],
		['203.0.113.8', 'a.example', 'fail'],
		['203.0.113.8', 'r.example', 'fail'],
		['192.0.2.4', 'absent.example', 'none'],
		['192.0.2.4', 'boucle.example', 'permerror'],
		['192.0.2.4', 'deux.example', 'permerror'],
		['192.0.2.4', 'faux.example', 'permerror'],
		['192.0.2.4', 'vide.example', 'permerror'],
		['192.0.2.4', 'panne.example', 'temperror'],
		['192.0.2.4', 'macro.example', 'pass'],
		['192.0.2.5', 'macro.example', 'softfail']
	])('%s pour %s : %s', async (ip, domain, result) => {
		expect((await evaluateSpf(ip, domain, `ana@${domain}`, z)).result).toBe(result);
	});
	it('compare les plages', () => {
		expect(inCidr('10.0.0.1', '10.0.0.0', 8)).toBe(true);
		expect(inCidr('10.0.0.1', '2001:db8::', 8)).toBe(false);
		expect(inCidr('::ffff:10.0.0.1', '10.0.0.1', null)).toBe(true);
		expect(inCidr('1.2.3.4', '1.2.3.4', 99)).toBe(false);
	});
});

describe('DMARC, remontée d’arbre RFC 9989', () => {
	it('domaine propre, puis organisationnel avec sp=', async () => {
		const r = zone({ 'TXT _dmarc.a.example': ['v=DMARC1; p=reject; sp=quarantine'] });
		expect(await discoverDmarc('a.example', r)).toMatchObject({
			policy: 'reject',
			foundAt: 'a.example'
		});
		expect(await discoverDmarc('x.y.a.example', r)).toMatchObject({
			policy: 'quarantine',
			organizational: 'a.example'
		});
		expect(await discoverDmarc('rien.example', r)).toMatchObject({ record: '', policy: '' });
	});
	it('psd=n arrête la remontée, huit requêtes au plus', async () => {
		const r = zone({
			'TXT _dmarc.b.a.example': ['v=DMARC1; p=none; psd=n'],
			'TXT _dmarc.a.example': ['v=DMARC1; p=reject']
		});
		expect(await discoverDmarc('x.b.a.example', r)).toMatchObject({
			organizational: 'b.a.example',
			policy: 'none'
		});
		expect((await discoverDmarc(`${'a.'.repeat(20)}example`, r)).queried).toHaveLength(8);
	});
});

/** Petit conteneur OLE valide avec une seule propriété, dans le mini-flux ou les secteurs normaux. */
function buildMsg(text: string): Uint8Array {
	const data = Buffer.from(text, 'utf16le');
	const small = data.length < 4096;
	const dataSectors = Math.ceil(Math.max(data.length, 1) / 512);
	const file = Buffer.alloc(512 * (4 + dataSectors));
	Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(file);
	file.writeUInt16LE(9, 30);
	file.writeUInt16LE(6, 32);
	file.writeUInt32LE(1, 48);
	file.writeUInt32LE(4096, 56);
	file.writeUInt32LE(small ? 2 : 0xfffffffe, 60);
	file.writeUInt32LE(0xfffffffe, 68);
	file.fill(0xff, 76, 512);
	file.writeUInt32LE(0, 76);
	const fat = 512;
	file.fill(0xff, fat, fat + 512);
	for (const [s, v] of [
		[0, 0xfffffffd],
		[1, 0xfffffffe],
		[2, 0xfffffffe]
	] as const)
		file.writeUInt32LE(v, fat + s * 4);
	for (let i = 0; i < dataSectors; i++)
		file.writeUInt32LE(i === dataSectors - 1 ? 0xfffffffe : 4 + i, fat + (3 + i) * 4);
	const entry = (i: number, name: string, child: number, start: number, size: number) => {
		const o = 1024 + i * 128;
		const n = Buffer.from(`${name}\0`, 'utf16le');
		n.copy(file, o);
		file.writeUInt16LE(n.length, o + 64);
		file.fill(0xff, o + 68, o + 80);
		file.writeUInt32LE(child, o + 76);
		file.writeUInt32LE(start, o + 116);
		file.writeUInt32LE(size, o + 120);
	};
	entry(0, 'Root Entry', 1, small ? 3 : 0xfffffffe, small ? dataSectors * 512 : 0);
	entry(1, '__substg1.0_007D001F', 0xffffffff, small ? 0 : 3, data.length);
	const minis = Math.ceil(data.length / 64);
	if (small)
		for (let i = 0; i < minis; i++)
			file.writeUInt32LE(i === minis - 1 ? 0xfffffffe : i + 1, 1536 + i * 4);
	data.copy(file, 2048);
	return new Uint8Array(file);
}

describe('fichier .msg', () => {
	it('lit les en-têtes, courts ou longs', () => {
		for (const text of [
			'From: é@a.example\r\nTo: b',
			`From: a@a.example\r\nX: ${'z'.repeat(3000)}`
		]) {
			const file = buildMsg(text);
			expect(isMsg(file)).toBe(true);
			expect(headersFromMsg(file)).toBe(text);
		}
	});
	it('ne boucle pas et ne plante pas sur un fichier abîmé', () => {
		const file = buildMsg('From: a@a.example');
		for (let i = 8; i < file.length; i += 7) {
			const bad = file.slice();
			bad[i] = (bad[i]! + 1) & 0xff;
			expect(['string', 'object']).toContain(typeof headersFromMsgSafe(bad));
		}
		expect(headersFromMsgSafe(file.slice(0, 700))).toBeNull();
	});
});
/** L'interface attrape l'exception ; on vérifie surtout l'absence de boucle infinie. */
function headersFromMsgSafe(b: Uint8Array) {
	try {
		return headersFromMsg(b);
	} catch {
		return null;
	}
}
