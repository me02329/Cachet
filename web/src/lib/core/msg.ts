/**
 * Lecture minimale d'un .msg Outlook (conteneur OLE/CFB, [MS-CFB]) : seulement la propriété
 * PidTagTransportMessageHeaders (0x007D). Toutes les chaînes de secteurs sont bornées.
 */
const MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
export const isMsg = (b: Uint8Array) => b.length > 512 && MAGIC.every((x, i) => b[i] === x);

const END = 0xfffffffa;

export function headersFromMsg(bytes: Uint8Array): string | null {
	const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const u32 = (o: number) => (o >= 0 && o + 4 <= v.byteLength ? v.getUint32(o, true) : 0xffffffff);
	const size = 1 << v.getUint16(30, true);
	const mini = 1 << v.getUint16(32, true);
	if (![512, 4096].includes(size) || mini !== 64) return null;
	const at = (sector: number) => (sector + 1) * size;
	const maxSectors = Math.ceil(bytes.length / size);

	// Table d'allocation : 109 entrées dans l'en-tête, puis chaîne DIFAT.
	const fatSectors: number[] = [];
	for (let i = 0; i < 109; i++) fatSectors.push(u32(76 + i * 4));
	let difat = u32(68);
	for (let n = 0; difat < END && n < maxSectors; n++) {
		for (let i = 0; i < size / 4 - 1; i++) fatSectors.push(u32(at(difat) + i * 4));
		difat = u32(at(difat) + size - 4);
	}
	const fat = fatSectors.filter((s) => s < END);
	const perSector = size / 4;
	const next = (s: number) => {
		const table = fat[Math.floor(s / perSector)];
		return table === undefined ? 0xffffffff : u32(at(table) + (s % perSector) * 4);
	};
	const read = (start: number, length = Infinity): Uint8Array => {
		const parts: Uint8Array[] = [];
		let total = 0;
		for (let s = start, n = 0; s < END && n < maxSectors && total < length; n++, s = next(s)) {
			const part = bytes.subarray(at(s), at(s) + size);
			parts.push(part);
			total += part.length;
		}
		const out = new Uint8Array(total);
		let o = 0;
		for (const p of parts) {
			out.set(p, o);
			o += p.length;
		}
		return length === Infinity ? out : out.subarray(0, length);
	};

	const dir = read(u32(48));
	const dv = new DataView(dir.buffer);
	const count = Math.floor(dir.length / 128);
	const entry = (i: number) => {
		const o = i * 128;
		const len = Math.min(dv.getUint16(o + 64, true), 64);
		return {
			name: new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.max(0, len - 2))),
			left: dv.getUint32(o + 68, true),
			right: dv.getUint32(o + 72, true),
			child: dv.getUint32(o + 76, true),
			start: dv.getUint32(o + 116, true),
			size: dv.getUint32(o + 120, true)
		};
	};
	if (!count) return null;
	const root = entry(0);

	// Seulement les enfants directs de la racine : un message joint a ses propres en-têtes.
	const seen = new Set<number>();
	const stack = [root.child];
	let found: ReturnType<typeof entry> | null = null;
	while (stack.length) {
		const i = stack.pop()!;
		if (i >= count || seen.has(i)) continue;
		seen.add(i);
		const e = entry(i);
		if (/^__substg1\.0_007D001[EF]$/i.test(e.name)) {
			found = e;
			break;
		}
		stack.push(e.left, e.right);
	}
	if (!found || !found.size) return null;

	let data: Uint8Array;
	if (found.size >= u32(56)) data = read(found.start, found.size);
	else {
		const container = read(root.start, root.size);
		const miniFat = read(u32(60));
		const mf = new DataView(miniFat.buffer);
		data = new Uint8Array(found.size);
		let o = 0;
		for (let s = found.start; s < END && o < found.size;) {
			const part = container.subarray(s * mini, s * mini + Math.min(mini, found.size - o));
			if (!part.length) break;
			data.set(part, o);
			o += part.length;
			s = s * 4 + 4 <= mf.byteLength ? mf.getUint32(s * 4, true) : 0xffffffff;
		}
	}
	const text = new TextDecoder(/F$/i.test(found.name) ? 'utf-16le' : 'windows-1252').decode(data);
	return text.replace(/\0+$/, '').trim() || null;
}
