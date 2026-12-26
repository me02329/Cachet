/**
 * Retrouve des en-têtes dans un texte collé : page web, citation, tableau, JSON, plis perdus…
 *
 * Règle de prudence : si le texte commence par un vrai champ, rien n'est sauté. Sinon un message
 * pourrait faire analyser de faux en-têtes placés dans son corps.
 */
import { L } from '#lib/i18n.svelte.ts';
export interface Intake {
	text: string;
	/** Ce qui a été adapté, à montrer à l'utilisateur. */
	notes: string[];
}

/** Champs ajoutés par le transport : ils distinguent une source d'un simple résumé. */
const TRANSPORT =
	/^(received|x-received|return-path|delivered-to|envelope-to|authentication-results|arc-[a-z-]+|dkim-signature|domainkey-signature|received-spf|message-id|mime-version|x-(ms|google|gm|forefront|microsoft|originating|spam|mailer|yahoo|ymail|proofpoint|mimecast|ironport)[a-z0-9-]*)$/i;
const COMMON =
	/^(from|to|cc|bcc|subject|date|sender|reply-to|in-reply-to|references|content-[a-z-]+|importance|priority|precedence|user-agent|thread-(topic|index)|list-[a-z-]+|auto-submitted|organization|accept-language|resent-[a-z-]+|errors-to|delivery-date|x-[a-z0-9-]+)$/i;
const known = (name: string) => TRANSPORT.test(name) || COMMON.test(name);

const MBOX = /^>?From \S/;
const INVISIBLE = /^[\uFEFF\u200B-\u200F\u2060]+/;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Nom du champ si la ligne en ouvre un ; écarte « h=From:To », « https:// », IPv6 et codes Microsoft. */
function fieldName(line: string): string | null {
	const m = /^([A-Za-z][A-Za-z0-9._-]{0,99})[ \t]*:(.*)$/.exec(line);
	if (!m) return null;
	const [, name, rest] = m as unknown as [string, string, string];
	if (known(name)) return name;
	if (rest.startsWith('//') || /^\S+;/.test(rest)) return null;
	if (/^[0-9a-f]{1,4}$/i.test(name) && /^[0-9a-f:]*:/i.test(rest)) return null;
	return name;
}
const knownField = (line: string) => {
	const name = fieldName(line);
	return name !== null && known(name);
};

/** En-têtes rendus par une API : [{ name, value }] (Gmail, Graph), { From: … }, ou source en chaîne. */
function fromJson(text: string): string | null {
	if (!/^\s*[[{"]/.test(text)) return null;
	let root: unknown;
	try {
		root = JSON.parse(text);
	} catch {
		return null;
	}
	const queue: unknown[] = [root];
	for (let i = 0; i < queue.length && i < 20_000; i++) {
		const node = queue[i];
		if (typeof node === 'string') {
			if (/\n/.test(node) && node.split(/\r?\n/, 40).filter(knownField).length >= 2) return node;
			continue;
		}
		if (typeof node !== 'object' || node === null) continue;
		const pairs: [string, string][] = [];
		if (Array.isArray(node)) {
			for (const item of node as unknown[]) {
				if (typeof item !== 'object' || item === null) continue;
				const o = Object.fromEntries(
					Object.entries(item).map(([k, v]) => [k.toLowerCase(), v as unknown])
				);
				const name = o.name ?? o.key ?? o.header;
				if (typeof name === 'string' && typeof o.value === 'string') pairs.push([name, o.value]);
			}
		} else
			for (const [k, v] of Object.entries(node))
				for (const x of Array.isArray(v) ? (v as unknown[]) : [v])
					if (typeof x === 'string') pairs.push([k, x]);
		if (pairs.filter(([k]) => known(k)).length >= 2)
			return pairs.map(([k, v]) => `${k}: ${v.replace(/\r?\n[ \t]*/g, '\n ')}`).join('\n');
		for (const child of Object.values(node)) queue.push(child);
	}
	return null;
}

/** Retire un préfixe porté par presque toutes les lignes : « > », « | », numéro de ligne. */
function stripPrefix(lines: string[], prefix: RegExp): string[] | null {
	const full = lines.filter((l) => l.trim());
	if (full.length < 2) return null;
	const hits = full.filter((l) => prefix.test(l));
	if (
		hits.length < full.length * 0.8 ||
		!hits.some((l) => knownField(l.replace(prefix, '').trim()))
	)
		return null;
	return lines.map((l) => l.replace(prefix, ''));
}

/** Tableau copié : « Nom<tab>valeur », ou nom et valeur sur deux lignes. */
function fromTable(lines: string[]): string[] | null {
	if (lines.filter((l) => knownField(l.trim())).length >= 2) return null;
	const row = /^\s*(?:\d+\s*\t\s*)?([A-Za-z][A-Za-z0-9-]*):?[ ]*\t+\s*(.*)$/;
	const isRow = (l: string) => {
		const m = row.exec(l);
		return m && known(m[1]!) ? m : null;
	};
	if (lines.filter(isRow).length >= 3)
		return lines.map((l) => {
			const m = row.exec(l);
			return m && (known(m[1]!) || /-/.test(m[1]!)) ? `${m[1]}: ${m[2]}` : l;
		});
	const alone = (l: string) => /^[A-Za-z][A-Za-z0-9-]*$/.test(l.trim()) && known(l.trim());
	if (lines.filter(alone).length < 3) return null;
	const out: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (!alone(lines[i]!)) out.push(lines[i]!);
		else {
			let next = i + 1;
			while (next < lines.length && !lines[next]!.trim()) next++;
			if (next >= lines.length || alone(lines[next]!)) out.push(`${lines[i]!.trim()}:`);
			else {
				out.push(`${lines[i]!.trim()}: ${lines[next]!.trim()}`);
				i = next;
			}
		}
	}
	return out;
}

interface Block {
	start: number;
	end: number;
}
function blocksOf(lines: string[]): Block[] {
	const out: Block[] = [];
	let start = -1;
	for (let i = 0; i <= lines.length; i++) {
		const empty = i === lines.length || !lines[i]!.trim();
		if (!empty && start < 0) start = i;
		if (empty && start >= 0) {
			out.push({ start, end: i });
			start = -1;
		}
	}
	return out;
}

/** Première ligne des en-têtes. */
function locate(lines: string[], blocks: Block[]): number {
	const stats = (b: Block) => {
		let first = -1;
		let common = 0;
		let transport = 0;
		let summary = false;
		for (let i = b.start; i < b.end; i++) {
			const line = lines[i]!.trim();
			// Page « Message d'origine » de Gmail : un résumé précède la source.
			if (/^(SPF|DKIM|DMARC)\s*:/.test(line)) summary = true;
			const name = fieldName(line);
			if (name === null || !known(name)) continue;
			if (first < 0) first = i;
			if (TRANSPORT.test(name)) transport++;
			else common++;
		}
		return { first, common, transport, summary };
	};
	const head = blocks[0];
	if (!head) return 0;
	const opening = stats(head);
	const direct = fieldName(lines[head.start]!.trim()) !== null || MBOX.test(lines[head.start]!);
	if (direct && !opening.summary) return head.start;

	let fallback = -1;
	let single = -1;
	for (const b of blocks) {
		const s = stats(b);
		if (s.first < 0) continue;
		if (s.transport && !s.summary) return s.first;
		if (s.common >= 2 && fallback < 0) fallback = s.first;
		if (single < 0) single = s.first;
	}
	return fallback >= 0 ? fallback : single >= 0 ? single : head.start;
}

/** Une ligne vide entre chaque champ : recolle, et s'arrête au vrai début du corps. */
function closeGaps(lines: string[], blocks: Block[]): string[] | null {
	const one = (b: Block) => {
		let fields = 0;
		for (let i = b.start; i < b.end; i++) if (fieldName(lines[i]!) !== null) fields++;
		return fields === 1 && fieldName(lines[b.start]!) !== null;
	};
	const folded = (b: Block) => /^[ \t]/.test(lines[b.start]!);
	if (blocks.length < 4) return null;
	const probe = blocks.slice(0, 8);
	if (!probe.every((b) => one(b) || folded(b)) || probe.filter(one).length < 3) return null;
	const gap = blocks[1]!.start - blocks[0]!.end;
	let n = 1;
	while (
		n < blocks.length &&
		blocks[n]!.start - blocks[n - 1]!.end <= gap &&
		(one(blocks[n]!) || folded(blocks[n]!))
	)
		n++;
	const head = blocks.slice(0, n).flatMap((b) => lines.slice(b.start, b.end));
	return n < blocks.length ? [...head, '', ...lines.slice(blocks[n]!.start)] : head;
}

export function intake(source: string): Intake {
	const notes: string[] = [];
	let text = source;

	const json = fromJson(text);
	if (json !== null) {
		text = json;
		notes.push(L('Headers extracted from JSON data.', 'En-têtes extraits de données JSON.'));
	} else if (!/\n[^\n]*\n/.test(text.trim()) && (text.match(/\\n/g)?.length ?? 0) >= 2) {
		text = text
			.trim()
			.replace(/^["']|["'],?$/g, '')
			.replace(/\\r\\n|\\n/g, '\n')
			.replace(/\\t/g, '\t')
			.replace(/\\"/g, '"');
		notes.push(L('“\\n” line breaks restored.', 'Retours à la ligne « \\n » rétablis.'));
	}
	if (/&lt;[^\s<>&]{1,300}&gt;/.test(text) && !/<[^\s<>@]{1,200}@[^\s<>]{1,300}>/.test(text)) {
		text = text
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&#0?39;/g, "'")
			.replace(/&nbsp;/g, ' ')
			.replace(/&amp;/g, '&');
		notes.push(L('HTML characters (“&lt;”) restored.', 'Caractères HTML (« &lt; ») rétablis.'));
	}

	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	let lines = text.split(/\r\n|\n|\r|\u2028|\u2029/).map((l) => {
		const clean = l.replace(INVISIBLE, '');
		// Les navigateurs copient des espaces insécables en guise de retrait ou après « : ».
		return clean.includes('\u00A0')
			? clean
					.replace(/^[ \t\u00A0]+/, (x) => ' '.repeat(x.length))
					.replace(/^([A-Za-z][\w.-]*)\u00A0*:\u00A0/, '$1: ')
			: clean;
	});

	for (const [prefix, note] of [
		[/^\s*(?:>[ ]?)+/, L('“>” quote marks removed.', 'Marques de citation « > » retirées.')],
		[/^\s*\|[ ]?/, L('“|” margin bars removed.', 'Barres de marge « | » retirées.')],
		[/^\s*\d{1,5}(?:[:.|)]\s?|\t| )/, L('Line numbers removed.', 'Numéros de ligne retirés.')]
	] as const) {
		const table = /^\s*\d+\s*\t\s*[A-Za-z][\w-]*\s*\t/;
		if (lines.filter((l) => table.test(l)).length >= 3) break;
		// La source commence par un champ : les « > » plus bas sont des citations du corps.
		if (knownField(lines.find((l) => l.trim()) ?? '')) break;
		const stripped = stripPrefix(lines, prefix);
		if (stripped) {
			lines = stripped;
			notes.push(note);
		}
	}
	const table = fromTable(lines);
	if (table) {
		lines = table;
		notes.push(L('Table converted to fields.', 'Tableau converti en champs.'));
	}

	const start = locate(lines, blocksOf(lines));
	const skipped = lines.slice(0, start).filter((l) => l.trim()).length;
	if (skipped)
		notes.push(
			L(
				`${plural(skipped, 'line', 'lines')} skipped before the headers.`,
				`${plural(skipped, 'ligne ignorée', 'lignes ignorées')} avant les en-têtes.`
			)
		);
	lines = lines.slice(start);

	// Bloc entièrement décalé : sans cela, chaque champ passerait pour la suite du premier.
	const margin = /^[ \t]+/.exec(lines[0] ?? '')?.[0];
	if (margin && knownField(lines[0]!.trim()))
		lines = lines.map((l) => (l.startsWith(margin) ? l.slice(margin.length) : l));

	const closed = closeGaps(lines, blocksOf(lines));
	if (closed) {
		lines = closed;
		notes.push(L('Blank lines between fields removed.', 'Lignes vides entre les champs retirées.'));
	}

	// Plis dont le retrait a disparu : la ligne appartient au champ précédent.
	let joined = 0;
	let open = false;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!;
		if (line === '') break;
		if (/^\s*```/.test(line)) {
			lines.splice(i);
			break;
		}
		// Bloc PGP collé aux en-têtes, sans ligne vide : le corps commence ici.
		if (open && line.startsWith('-----BEGIN PGP ')) {
			lines.splice(i, 0, '');
			break;
		}
		if (/^[ \t]/.test(line)) continue;
		// « Subject: » seul sur sa ligne : la suivante est sa valeur, même si elle commence par « Re: ».
		const awaited = i > 0 && /^[A-Za-z][\w.-]*[ \t]*:\s*$/.test(lines[i - 1]!) && !knownField(line);
		if (fieldName(line) !== null && !awaited) open = true;
		else if (open && (awaited || !/^[!-9;-~]+:\s/.test(line))) {
			lines[i] = ` ${line}`;
			joined++;
		}
	}
	if (joined)
		notes.push(
			L(
				`${plural(joined, 'unindented line', 'unindented lines')} joined to the previous field.`,
				`${plural(joined, 'ligne sans retrait rattachée', 'lignes sans retrait rattachées')} au champ précédent.`
			)
		);
	return { text: lines.join(eol), notes };
}

/** Un fichier est lu octet par octet s'il commence par un champ ; sinon comme un texte collé. */
export function looksRaw(bytes: Uint8Array): boolean {
	const text = new TextDecoder('utf-8').decode(bytes.subarray(0, 4096)).replace(INVISIBLE, '');
	const line = text.split(/\r\n|\n|\r/).find((l) => l.trim()) ?? '';
	return MBOX.test(line) || fieldName(line) !== null;
}
/** Un message par élément : archive mbox découpée, fichier d'Apple Mail débarrassé de son enrobage. */
export function splitMessages(bytes: Uint8Array): Uint8Array[] {
	const start = new TextDecoder('latin1').decode(bytes.subarray(0, 400));
	// .emlx : la première ligne donne la taille du message, un bloc XML le suit.
	const apple = /^(\d{1,9})\s*\n(?=[!-9;-~]+:)/.exec(start);
	if (apple) return [bytes.subarray(apple[0].length, apple[0].length + Number(apple[1]))];
	if (!/^From \S.*\d{2}:\d{2}/.test(start)) return [bytes];
	const cuts = [0];
	for (let i = bytes.indexOf(10); i >= 0; i = bytes.indexOf(10, i + 1)) {
		// « From » après une ligne vide, suivi d'une date puis d'un champ.
		if (bytes[i + 1] !== 70 || bytes[i + 2] !== 114 || bytes[i + 5] !== 32) continue;
		if (bytes[i - 1] !== 10 && !(bytes[i - 1] === 13 && bytes[i - 2] === 10)) continue;
		const line = new TextDecoder('latin1').decode(bytes.subarray(i + 1, i + 600));
		if (/^From \S[^\n]*\d{1,2}:\d{2}[^\n]*\n>?[!-9;-~]+( |:)/.test(line)) cuts.push(i + 1);
	}
	return cuts.map((c, k) => bytes.subarray(c, cuts[k + 1]));
}
export function decodeText(bytes: Uint8Array): string {
	const utf16 =
		bytes[0] === 0xff && bytes[1] === 0xfe
			? 'utf-16le'
			: bytes[0] === 0xfe && bytes[1] === 0xff
				? 'utf-16be'
				: null;
	return new TextDecoder(utf16 ?? 'utf-8').decode(bytes);
}

/** Message d'erreur adapté, ou null si des champs ont été trouvés. */
export function whyEmpty(source: string): string | null {
	const { text } = intake(source);
	const lines = text.split(/\r?\n/);
	const end = lines.findIndex((l) => l === '');
	const head = end < 0 ? lines : lines.slice(0, end);
	if (head.some((l) => knownField(l))) return null;
	if (/^\s*(De|Envoyé|Von|Da|À|Objet)\s*:/m.test(source))
		return L(
			'These are the lines of a forwarded message, not its headers. Open the original message and display its source.',
			"Ce sont les lignes d'un message transféré, pas ses en-têtes. Ouvrir le message d'origine et afficher sa source."
		);
	if (/^-----BEGIN PGP /m.test(source))
		return L(
			'This is only the PGP block, without the headers of the message. Open the message and display its full source.',
			"C'est seulement le bloc PGP, sans les en-têtes du message. Ouvrir le message et afficher sa source complète."
		);
	if (head.some((l) => fieldName(l) !== null)) return null;
	return L(
		'No field recognised. Paste lines of the form “From: …”, as shown by your mail client.',
		"Aucun champ reconnu. Coller les lignes de la forme « From: … », telles qu'affichées par la messagerie."
	);
}
