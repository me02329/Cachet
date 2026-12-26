/** Compare les en-têtes de deux messages, champ par champ puis mot par mot. */
import { readingOrder } from './format.ts';
import type { Header } from './headers.ts';

export interface Part {
	text: string;
	same: boolean;
}
export interface FieldDiff {
	name: string;
	/** Champ absent d'un côté : `null`. */
	left: Part[] | null;
	right: Part[] | null;
	same: boolean;
	/** Champ propre à chaque envoi (date, identifiant, trajet) : l'écart n'a rien d'étonnant. */
	usual: boolean;
}

const USUAL =
	/^(date|delivery-date|subject|message-id|received|x-received|dkim-signature|arc-.*|x-google-.*|x-gm-.*|x-ms-exchange-.*)$/;
/** Au-delà, la comparaison mot à mot coûte cher et ne se lit plus. */
const MAX = 800;

const words = (s: string) => s.match(/[\p{L}\p{N}]+|\s+|[^\p{L}\p{N}\s]/gu) ?? [];

/** Plus longue suite commune de mots. */
export function diffWords(a: string, b: string): [Part[], Part[]] {
	const whole: [Part[], Part[]] = [[{ text: a, same: a === b }], [{ text: b, same: a === b }]];
	if (a === b) return whole;
	const [x, y] = [words(a), words(b)];
	if (!x.length || !y.length || x.length > MAX || y.length > MAX) return whole;
	const width = y.length + 1;
	const table = new Uint16Array((x.length + 1) * width);
	for (let i = x.length - 1; i >= 0; i--)
		for (let j = y.length - 1; j >= 0; j--)
			table[i * width + j] =
				x[i] === y[j]
					? table[(i + 1) * width + j + 1]! + 1
					: Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!);
	const out: [Part[], Part[]] = [[], []];
	const push = (list: Part[], text: string, same: boolean) => {
		const last = list.at(-1);
		if (last?.same === same) last.text += text;
		else list.push({ text, same });
	};
	let [i, j] = [0, 0];
	while (i < x.length || j < y.length) {
		if (i < x.length && j < y.length && x[i] === y[j]) {
			push(out[0], x[i++]!, true);
			push(out[1], y[j++]!, true);
		} else if (
			j >= y.length ||
			(i < x.length && table[(i + 1) * width + j]! >= table[i * width + j + 1]!)
		)
			push(out[0], x[i++]!, false);
		else push(out[1], y[j++]!, false);
	}
	// Quelques signes de ponctuation en commun ne font pas une ressemblance.
	const shared = out[0].filter((p) => p.same && /[\p{L}\p{N}]/u.test(p.text)).length;
	return shared ? out : whole;
}

/** Un champ répété (Received) s'aligne depuis le haut : du côté du destinataire, souvent commun. */
export function diffHeaders(a: Header[], b: Header[]): FieldDiff[] {
	const keys = readingOrder([...a, ...b])
		.flatMap((g) => g.headers.map((h) => h.key))
		.filter((k, i, all) => all.indexOf(k) === i);
	return keys.flatMap((key) => {
		const [l, r] = [a, b].map((list) => list.filter((h) => h.key === key)) as [Header[], Header[]];
		return Array.from({ length: Math.max(l.length, r.length) }, (_, i): FieldDiff => {
			const [x, y] = [l[i], r[i]];
			const usual = USUAL.test(key);
			const name = (x ?? y)!.name;
			if (!x || !y) {
				const only = [{ text: (x ?? y)!.decoded, same: false }];
				return { name, left: x ? only : null, right: y ? only : null, same: false, usual };
			}
			const [left, right] = diffWords(x.decoded, y.decoded);
			return { name, left, right, same: x.decoded === y.decoded, usual };
		});
	});
}
