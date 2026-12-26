/** Chiffrement et signature du contenu : OpenPGP et S/MIME. Reconnus et décrits, jamais vérifiés. */
export interface Protection {
	format: 'PGP' | 'S/MIME';
	what: 'signed' | 'encrypted' | 'key';
	/** Identifiants de clé écrits dans le bloc : signataire, ou destinataires s'il est chiffré. */
	keys: string[];
	/** Date écrite par le signataire. */
	date: number | null;
}

const hex = (b: Uint8Array) =>
	[...b].map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join('');
const uint = (b: Uint8Array, at: number) =>
	((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;

/** Octets d'un bloc « -----BEGIN PGP … ----- », sans ses champs ni sa somme de contrôle. */
function dearmor(block: string): Uint8Array {
	const lines = block.split(/\r?\n/).slice(1);
	const blank = lines.findIndex((l) => !l.trim());
	const data = lines
		.slice(blank + 1)
		.filter((l) => !/^\s*(=|-----)/.test(l))
		.join('')
		.replace(/[^A-Za-z0-9+/=]/g, '');
	return Uint8Array.from(atob(data.slice(0, data.length - (data.length % 4))), (c) =>
		c.charCodeAt(0)
	);
}

/** Lit l'en-tête des paquets OpenPGP (RFC 9580) : assez pour nommer les clés et dater. */
function readPackets(bytes: Uint8Array): Pick<Protection, 'keys' | 'date'> {
	const keys = new Set<string>();
	let date: number | null = null;
	for (let at = 0, n = 0; at < bytes.length && n < 50; n++) {
		const head = bytes[at++]!;
		if (!(head & 0x80)) break;
		let tag = head & 0x3f;
		let size: number;
		if (head & 0x40) {
			const a = bytes[at++]!;
			if (a < 192) size = a;
			else if (a < 224) size = ((a - 192) << 8) + bytes[at++]! + 192;
			else if (a === 255) {
				size = uint(bytes, at);
				at += 4;
			} else break;
		} else {
			tag = (head >> 2) & 15;
			const kind = head & 3;
			if (kind === 3) break;
			const width = 1 << kind;
			size = 0;
			for (let i = 0; i < width; i++) size = size * 256 + bytes[at++]!;
		}
		const p = bytes.subarray(at, at + size);
		at += size;
		if (tag === 1 && p[0] === 3) keys.add(hex(p.subarray(1, 9)));
		if (tag !== 2) continue;
		if (p[0] === 3) {
			date ??= uint(p, 3) * 1000;
			keys.add(hex(p.subarray(7, 15)));
		} else if (p[0] === 4) {
			let i = 4;
			for (let zone = 0; zone < 2 && i + 2 <= p.length; zone++) {
				const end = i + 2 + ((p[i]! << 8) | p[i + 1]!);
				i += 2;
				while (i < end) {
					let length = p[i++]!;
					if (length >= 192 && length < 255) length = ((length - 192) << 8) + p[i++]! + 192;
					else if (length === 255) {
						length = uint(p, i);
						i += 4;
					}
					if (length < 1) break;
					const type = p[i]! & 0x7f;
					if (type === 2) date ??= uint(p, i + 1) * 1000;
					if (type === 16) keys.add(hex(p.subarray(i + 1, i + 9)));
					i += length;
				}
				i = end;
			}
		}
	}
	// Un identifiant nul cache volontairement le destinataire.
	keys.delete('0'.repeat(16));
	return { keys: [...keys], date };
}

/** Blocs PGP écrits dans un texte. */
export function findPgp(text: string): Protection[] {
	const out: Protection[] = [];
	const mark =
		/-----BEGIN PGP (SIGNATURE|MESSAGE|PUBLIC KEY BLOCK)-----[^]*?(?:-----END PGP \1-----|$)/g;
	for (const m of text.matchAll(mark)) {
		let read: Pick<Protection, 'keys' | 'date'> = { keys: [], date: null };
		try {
			read = readPackets(dearmor(m[0]));
		} catch {
			/* bloc abîmé : il reste signalé, sans détail */
		}
		const what = m[1] === 'SIGNATURE' ? 'signed' : m[1] === 'MESSAGE' ? 'encrypted' : 'key';
		out.push({ format: 'PGP', what, ...read });
		if (out.length >= 10) break;
	}
	return out;
}

/**
 * Le corps n'est-il qu'un bloc chiffré ? Proton le montre ainsi, sous les en-têtes du message
 * déchiffré. Un seul mot en dehors du bloc, et le corps se lit normalement : sinon un faux bloc
 * suffirait à cacher des liens.
 */
export const isLocked = (body: string) =>
	/^-----BEGIN PGP MESSAGE-----[ \t]*(\r?\n([A-Za-z-]+: [^\n]*\n)*[A-Za-z0-9+/=\s]*(-----[-A-Z ]*)?)?$/.test(
		body.trim()
	);

/** S/MIME d'après le type annoncé ; `smime-type` distingue signature et chiffrement. */
export function smimeOf(type: string, smimeType: string): Protection | null {
	const base: Omit<Protection, 'what'> = { format: 'S/MIME', keys: [], date: null };
	if (/^application\/(x-)?pkcs7-signature$/.test(type)) return { ...base, what: 'signed' };
	if (!/^application\/(x-)?pkcs7-mime$/.test(type)) return null;
	return { ...base, what: /^signed/i.test(smimeType) ? 'signed' : 'encrypted' };
}
