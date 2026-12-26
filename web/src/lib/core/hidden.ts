/** Adresse cachée dans un lien : paramètre, chemin ou ancre, encodés ou non. Rien n'est ouvert. */

export interface Hidden {
	url: string;
	/** Base64, hexadécimal ou ROT13 : illisible à l'œil, contrairement à un simple `?url=`. */
	encoded: boolean;
}

const WEB = /https?:\/\/[^\s"'<>\\]+/i;
const text = (bytes: Iterable<number>) => new TextDecoder().decode(Uint8Array.from(bytes));

/** Lectures possibles d'une valeur ; seule celle qui révèle une adresse sera retenue. */
function readings(s: string): { value: string; encoded: boolean }[] {
	const out: { value: string; encoded: boolean }[] = [];
	if (/%[0-9a-f]{2}/i.test(s))
		try {
			out.push({ value: decodeURIComponent(s), encoded: false });
		} catch {
			/* séquence % invalide */
		}
	if (/^(?:[0-9a-f]{2}){10,}$/i.test(s))
		out.push({ value: text(s.match(/../g)!.map((x) => parseInt(x, 16))), encoded: true });
	if (/^[\w+/-]{14,}={0,2}$/.test(s))
		try {
			const bin = atob(s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/'));
			out.push({ value: text([...bin].map((c) => c.charCodeAt(0))), encoded: true });
		} catch {
			/* longueur impossible en Base64 */
		}
	if (/^uggcf?:/i.test(s))
		out.push({
			value: s.replace(/[a-z]/gi, (c) => {
				const base = c <= 'Z' ? 65 : 97;
				return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
			}),
			encoded: true
		});
	return out;
}

export function hiddenUrl(href: string, depth = 0): Hidden | null {
	let u: URL;
	try {
		u = new URL(href);
	} catch {
		return null;
	}
	if (!/^https?:$/.test(u.protocol)) return null;
	const queue = [
		...[...u.searchParams.values()].map((v) => v.replace(/ /g, '+')),
		u.hash.slice(1),
		u.pathname,
		...u.pathname.split('/')
	]
		.filter((v) => v.length > 9)
		.map((value) => ({ value, encoded: false, level: 0 }));
	for (let i = 0; i < queue.length && i < 100; i++) {
		const { value, encoded, level } = queue[i]!;
		const found = WEB.exec(value)?.[0];
		if (found && URL.canParse(found) && new URL(found).hostname.includes('.')) {
			// Un filtre de messagerie enveloppe souvent un lien qui en cachait déjà un autre.
			const inner = depth < 3 ? hiddenUrl(found, depth + 1) : null;
			return { url: inner?.url ?? found, encoded: encoded || !!inner?.encoded };
		}
		if (level < 4)
			for (const r of readings(value))
				queue.push({ value: r.value, encoded: encoded || r.encoded, level: level + 1 });
	}
	return null;
}
