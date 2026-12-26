/** Indicateurs à rechercher, rapport, comparaison. */
import { L } from '#lib/i18n.svelte.ts';
import type { Analysis } from './analyze';
import { formatDate, formatDuration } from './date';
import { severityLabel } from './rules';
import { summarize } from './summary';
import { isExternalIp, isIp, orgDomain } from './domain';

export type IocType = 'IP' | 'Domain' | 'Address' | 'Identifier' | 'URL';
export interface Ioc {
	type: IocType;
	value: string;
	/** Où l'indicateur a été lu. */
	source: string;
	/** Lu sous la limite de confiance : l'émetteur a pu l'inventer. */
	declared: boolean;
	/** Rang du champ d'origine ; null si l'indicateur vient du corps. */
	header: number | null;
}

export const iocLabel = (t: IocType): string =>
	({
		IP: 'IP',
		Domain: L('Domain', 'Domaine'),
		Address: L('Address', 'Adresse'),
		Identifier: L('Identifier', 'Identifiant'),
		URL: 'URL'
	})[t];
const TRUST = () => ({
	trusted: L('trusted', 'retenus'),
	unconfirmed: L('to be confirmed', 'à confirmer'),
	none: L('none', 'aucun')
});

/** Neutralise un indicateur pour qu'il ne soit pas cliquable. */
export const defang = (s: string) =>
	s
		.replace(/\./g, '[.]')
		.replace(/@/g, '[@]')
		.replace(/^http/i, 'hxxp')
		.replace(/:(?=[0-9a-f]*:)/gi, '[:]');

export function extractIocs(a: Analysis): Ioc[] {
	const out = new Map<string, Ioc>();
	const add = (
		type: IocType,
		value: string | null | undefined,
		source: string,
		declared: boolean,
		header: number | null
	) => {
		if (!value) return;
		const key = `${type}:${value.toLowerCase()}`;
		const old = out.get(key);
		if (!old) out.set(key, { type, value, source, declared, header });
		else if (old.declared && !declared) out.set(key, { ...old, source, declared, header });
	};
	for (const h of [...a.route.hops].reverse()) {
		const own = h.trusted && !h.edge;
		if (h.ip && isExternalIp(h.ip) && !own)
			add(
				'IP',
				h.ip,
				L(`Received, hop ${h.n}`, `Received, saut ${h.n}`),
				!h.trusted,
				h.header.index
			);
		if (!own)
			add(
				'Domain',
				h.rdns,
				L(`Reverse DNS, hop ${h.n}`, `DNS inverse, saut ${h.n}`),
				!h.trusted,
				h.header.index
			);
	}
	const origin = a.message.headers.find((h) =>
		['x-originating-ip', 'x-sender-ip', 'x-source-ip'].includes(h.key)
	);
	if (origin) add('IP', origin.value.replace(/[[\]]/g, '').trim(), origin.name, true, origin.index);
	const people = [
		['From', a.from],
		['Reply-To', a.replyTo],
		['Sender', a.sender],
		['Return-Path', a.returnPath ? [a.returnPath] : []]
	] as const;
	const at = (name: string) =>
		a.message.headers.find((h) => h.key === name.toLowerCase())?.index ?? null;
	for (const [name, list] of people)
		for (const x of list) {
			if (!x.domain) continue;
			add('Address', x.address, name, true, at(name));
			add('Domain', orgDomain(x.domain) || x.domain, name, true, at(name));
		}
	for (const s of a.auth.signatures)
		add('Domain', s.domain, 'DKIM-Signature (d=)', true, s.header.index);
	for (const l of a.content?.links ?? [])
		if (l.host) {
			add('URL', l.href, L('Link in the message', 'Lien du message'), false, null);
			add(
				isIp(l.host) ? 'IP' : 'Domain',
				isIp(l.host) ? l.host : orgDomain(l.host) || l.host,
				L('Link in the message', 'Lien du message'),
				false,
				null
			);
		}
	for (const l of a.content?.links ?? [])
		if (l.target) {
			const where = L('Address inside a link', 'Adresse contenue dans un lien');
			const ip = isIp(l.targetHost);
			add('URL', l.target, where, false, null);
			add(
				ip ? 'IP' : 'Domain',
				ip ? l.targetHost : orgDomain(l.targetHost) || l.targetHost,
				where,
				false,
				null
			);
		}
	add('Identifier', a.messageId, 'Message-ID', true, at('Message-ID'));
	return [...out.values()];
}

const md = (s: string) => s.replace(/([\\`*_|<>[\]])/g, '\\$1').replace(/[\r\n]+/g, ' ');

export function toMarkdown(a: Analysis): string {
	const l: string[] = [];
	const who = (x: Analysis['from']) =>
		x.map((p) => (p.name ? `${p.name} (${defang(p.address)})` : defang(p.address))).join(', ') ||
		L('missing', 'absent');
	l.push(
		L(
			`# Header analysis: ${md(a.subject || 'no subject')}`,
			`# Analyse d'en-têtes : ${md(a.subject || 'sans objet')}`
		),
		'',
		`**${a.verdict.title}.** ${a.verdict.text}`,
		''
	);
	l.push('## Message', '', L('| Field | Value |', '| Champ | Valeur |'), '|---|---|');
	for (const [k, v] of [
		[L('Displayed sender', 'Expéditeur affiché'), who(a.from)],
		[
			L('Envelope', 'Enveloppe'),
			a.returnPath ? defang(a.returnPath.address) : L('missing', 'absente')
		],
		[L('Reply to', 'Réponse à'), a.replyTo.length ? who(a.replyTo) : L('same', 'idem')],
		[L('Recipient', 'Destinataire'), who(a.to)],
		[
			'Date',
			a.date
				? formatDate(a.date.epoch, a.date.offset)
				: L('missing or unreadable', 'absente ou illisible')
		],
		['Message-ID', a.messageId ? defang(a.messageId) : L('missing', 'absent')],
		[L('Source IP', 'IP source'), a.sourceIp ? defang(a.sourceIp) : L('unknown', 'inconnue')]
	] as const)
		l.push(`| ${k} | ${md(v)} |`);
	const { spf, dkim, dmarc } = a.auth;
	l.push(
		'',
		L('## Authentication', '## Authentification'),
		'',
		L(
			`Results read from the headers (${TRUST()[a.auth.trust]}${a.auth.server ? `, ${defang(a.auth.server)}` : ''}).`,
			`Résultats lus dans les en-têtes (${TRUST()[a.auth.trust]}${a.auth.server ? `, ${defang(a.auth.server)}` : ''}).`
		),
		''
	);
	l.push(
		L(
			`- SPF: ${spf ? `${spf.result}, ${defang(spf.domain)}, ${spf.align === 'none' ? 'not aligned' : 'aligned'}` : 'absent'}`,
			`- SPF : ${spf ? `${spf.result}, ${defang(spf.domain)}, ${spf.align === 'none' ? 'non aligné' : 'aligné'}` : 'absent'}`
		)
	);
	for (const d of dkim)
		l.push(
			L(
				`- DKIM: ${d.result}, ${defang(d.domain)}, ${d.align === 'none' ? 'not aligned' : 'aligned'}`,
				`- DKIM : ${d.result}, ${defang(d.domain)}, ${d.align === 'none' ? 'non aligné' : 'aligné'}`
			)
		);
	if (!dkim.length) l.push(L('- DKIM: absent', '- DKIM : absent'));
	l.push(
		L(
			`- DMARC: ${dmarc?.result ?? 'absent'}${dmarc?.policy ? ` (policy ${dmarc.policy})` : ''}`,
			`- DMARC : ${dmarc?.result ?? 'absent'}${dmarc?.policy ? ` (politique ${dmarc.policy})` : ''}`
		),
		''
	);
	l.push(
		L('## Summary', '## Résumé'),
		'',
		md(summarize(a).join(' ')),
		'',
		L('## Findings', '## Constats'),
		''
	);
	if (!a.findings.length) l.push(L('None.', 'Aucun.'));
	for (const f of a.findings) {
		l.push(`- **[${severityLabel(f.severity)}] ${md(f.title)}**${L(':', ' :')} ${md(f.why)}`);
		if (f.legit)
			l.push(
				L(
					`  - Possible legitimate cause: ${md(f.legit)}`,
					`  - Cause légitime possible : ${md(f.legit)}`
				)
			);
	}
	l.push(
		'',
		L('## Route', '## Trajet'),
		'',
		L(
			'| Hop | From | By | Protocol | Delay | Reliability |',
			'| Saut | De | Par | Protocole | Écart | Fiabilité |'
		),
		'|---|---|---|---|---|---|'
	);
	for (const h of a.route.hops)
		l.push(
			L(
				`| ${h.n} | ${md(defang(h.rdns ?? h.helo ?? '?'))} ${h.ip ? defang(h.ip) : ''} | ${md(defang(h.by ?? '?'))} | ${md(h.protocol ?? '?')} | ${h.delay === null ? '' : formatDuration(h.delay)} | ${h.trusted ? 'observed' : 'claimed'} |`,
				`| ${h.n} | ${md(defang(h.rdns ?? h.helo ?? '?'))} ${h.ip ? defang(h.ip) : ''} | ${md(defang(h.by ?? '?'))} | ${md(h.protocol ?? '?')} | ${h.delay === null ? '' : formatDuration(h.delay)} | ${h.trusted ? 'constaté' : 'déclaré'} |`
			)
		);
	l.push(
		'',
		L('## Indicators', '## Indicateurs'),
		'',
		L('| Type | Value | Source |', '| Type | Valeur | Source |'),
		'|---|---|---|'
	);
	for (const i of extractIocs(a))
		l.push(
			L(
				`| ${iocLabel(i.type)} | ${md(defang(i.value))} | ${md(i.source)}${i.declared ? ' (claimed)' : ''} |`,
				`| ${iocLabel(i.type)} | ${md(defang(i.value))} | ${md(i.source)}${i.declared ? ' (déclaré)' : ''} |`
			)
		);
	return l.join('\n') + '\n';
}

export function toJson(a: Analysis): string {
	return JSON.stringify(
		{
			verdict: a.verdict,
			from: a.from,
			replyTo: a.replyTo,
			returnPath: a.returnPath,
			to: a.to,
			subject: a.subject,
			date: a.date ? new Date(a.date.epoch).toISOString() : null,
			messageId: a.messageId,
			sourceIp: a.sourceIp,
			auth: {
				trust: a.auth.trust,
				server: a.auth.server,
				spf: a.auth.spf,
				dkim: a.auth.dkim,
				dmarc: a.auth.dmarc,
				computed: a.auth.computed,
				compauth: a.auth.compauth
			},
			hops: a.route.hops.map(({ header, date, ...h }) => ({
				...h,
				date: date ? new Date(date.epoch).toISOString() : null,
				raw: header.value
			})),
			findings: a.findings,
			iocs: extractIocs(a),
			headers: a.message.headers.map((h) => ({ name: h.name, value: h.value }))
		},
		null,
		2
	);
}

export function toCsv(iocs: Ioc[]): string {
	// Un tableur exécuterait une cellule commençant par = + - @ : on la neutralise.
	const cell = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
	return (
		[
			'type,value,source,claimed',
			...iocs.map((i) =>
				[iocLabel(i.type), i.value, i.source, i.declared ? 'yes' : 'no'].map(cell).join(',')
			)
		].join('\r\n') + '\r\n'
	);
}

export interface DiffRow {
	label: string;
	left: string;
	right: string;
	same: boolean;
}
/** Points qui distinguent un vrai message de son imitation. */
export function compare(a: Analysis, b: Analysis): DiffRow[] {
	const row = (label: string, f: (x: Analysis) => string): DiffRow => {
		const left = f(a) || L('missing', 'absent');
		const right = f(b) || L('missing', 'absent');
		return { label, left, right, same: left.toLowerCase() === right.toLowerCase() };
	};
	return [
		row(L('Display name', 'Nom affiché'), (x) => x.from[0]?.name ?? ''),
		row(L('Displayed address', 'Adresse affichée'), (x) => x.from[0]?.address ?? ''),
		row(L('Envelope domain', "Domaine de l'enveloppe"), (x) => orgDomain(x.returnPath?.domain)),
		row(L('Reply to', 'Réponse à'), (x) => x.replyTo[0]?.address ?? ''),
		row(L('Source IP', 'IP source'), (x) => x.sourceIp ?? ''),
		row(L('Source server', 'Serveur source'), (x) =>
			orgDomain(x.route.edge?.rdns ?? x.route.edge?.helo)
		),
		row('SPF', (x) => x.auth.spf?.result ?? ''),
		row('DKIM', (x) => x.auth.dkim.map((d) => `${d.result} (${d.domain})`).join(', ')),
		row(L('Signing domains', 'Domaines signataires'), (x) =>
			[...new Set(x.auth.signatures.map((s) => s.domain))].sort().join(', ')
		),
		row(L('DKIM selectors', 'Sélecteurs DKIM'), (x) =>
			[...new Set(x.auth.signatures.map((s) => s.selector))].sort().join(', ')
		),
		row('DMARC', (x) => x.auth.dmarc?.result ?? ''),
		row(L('Message-ID domain', 'Domaine du Message-ID'), (x) =>
			orgDomain(x.messageId.replace(/^.*@|>$/g, ''))
		),
		row(
			L('Sending software', "Logiciel d'envoi"),
			(x) => x.message.headers.find((h) => ['x-mailer', 'user-agent'].includes(h.key))?.value ?? ''
		),
		row(L('Date time zone', 'Fuseau de la Date'), (x) =>
			x.date?.offset == null
				? ''
				: `UTC${x.date.offset < 0 ? '−' : '+'}${Math.abs(x.date.offset) / 60}`
		),
		row(L('Number of hops', 'Nombre de sauts'), (x) => String(x.route.hops.length)),
		row(L('Fields present', 'Champs présents'), (x) =>
			[...new Set(x.message.headers.map((h) => h.key))].sort().join(', ')
		)
	];
}
