/** Mots encodés « =?charset?B|Q?…?= » (RFC 2047). */
const WORD = /=\?([^?\s]{1,40})\?([bq])\?([^?]*)\?=/gi;

function toBytes(encoding: string, data: string): Uint8Array {
	if (encoding.toLowerCase() === 'b') {
		try {
			const bin = atob(data.replace(/[^A-Za-z0-9+/]/g, ''));
			return Uint8Array.from(bin, (c) => c.charCodeAt(0));
		} catch {
			return new TextEncoder().encode(data);
		}
	}
	const out: number[] = [];
	for (let i = 0; i < data.length; i++) {
		const c = data[i]!;
		const hex = data.slice(i + 1, i + 3);
		if (c === '_') out.push(32);
		else if (c === '=' && /^[0-9a-f]{2}$/i.test(hex)) {
			out.push(parseInt(hex, 16));
			i += 2;
		} else out.push(...new TextEncoder().encode(c));
	}
	return Uint8Array.from(out);
}

function decodeBytes(charset: string, bytes: Uint8Array): string {
	try {
		return new TextDecoder(charset).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

export function decodeWords(text: string): string {
	if (!text.includes('=?')) return text;
	const matches = [...text.matchAll(WORD)];
	let out = '';
	let pos = 0;
	// Un caractère multi-octets peut être coupé entre deux mots voisins : on joint les octets d'abord.
	let pending: { charset: string; bytes: number[] } | null = null;
	const flush = () => {
		if (pending) out += decodeBytes(pending.charset, Uint8Array.from(pending.bytes));
		pending = null;
	};
	for (const m of matches) {
		const gap = text.slice(pos, m.index);
		const charset = m[1]!.split('*')[0]!.toLowerCase();
		const bytes = toBytes(m[2]!, m[3]!);
		const adjacent = pending !== null && /^\s*$/.test(gap);
		const same = adjacent && (pending as { charset: string } | null)?.charset === charset;
		if (!same) {
			flush();
			if (!adjacent) out += gap;
			pending = { charset, bytes: [] };
		}
		for (const b of bytes) pending!.bytes.push(b);
		pos = m.index + m[0].length;
	}
	flush();
	return out + text.slice(pos);
}
