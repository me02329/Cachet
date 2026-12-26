import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseDkim } from './authres';
import { canonicalBody, checkBody } from './dkim';
import { all, parseMessage } from './headers';
import { headersFromMsg, isMsg } from './msg';

const bytes = (s: string) => new TextEncoder().encode(s);

/** Message portant l'empreinte de son corps, comme la pose un serveur, puis modifié ou non. */
function signed(c: string, tamper = (s: string) => s) {
	const body = 'Bonjour  Paul, \r\n\r\nÀ bientôt.\r\n\r\n\r\n';
	const bh = createHash('sha256')
		.update(canonicalBody(bytes(body), c.split('/')[1] ?? 'simple'), 'latin1')
		.digest('base64');
	const field = `DKIM-Signature: v=1; a=rsa-sha256; c=${c}; d=a.example; s=k;\r\n\th=from; bh=${bh};\r\n\tb=AAAA`;
	const message = parseMessage(bytes(tamper(`${field}\r\nFrom: ana@a.example\r\n\r\n${body}`)));
	return { message, sig: parseDkim(all(message, 'dkim-signature')[0]!) };
}

describe('DKIM', () => {
	it('exemples de canonisation de la RFC 6376', () => {
		const body = bytes(' C \r\nD \t E\r\n\r\n\r\n');
		expect(canonicalBody(body, 'relaxed')).toBe(' C\r\nD E\r\n');
		expect(canonicalBody(body, 'simple')).toBe(' C \r\nD \t E\r\n');
		expect(canonicalBody(bytes(''), 'simple')).toBe('\r\n');
		expect(canonicalBody(bytes(''), 'relaxed')).toBe('');
	});
	it.each(['relaxed/relaxed', 'simple/simple', 'relaxed'])('corps intact, %s', async (c) => {
		const { message, sig } = signed(c);
		expect((await checkBody(message, sig)).state).toBe('ok');
	});
	it('détecte un corps modifié', async () => {
		const { message, sig } = signed('relaxed/relaxed', (s) => s.replace('Bonjour', 'Virement'));
		expect((await checkBody(message, sig)).state).toBe('different');
	});
	it('ne conclut pas sur un message collé', async () => {
		const { sig } = signed('relaxed/relaxed');
		expect((await checkBody(parseMessage('A: b\n\ncorps'), sig)).state).toBe('unverifiable');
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
