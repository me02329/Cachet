/** Onglets et panneaux. Les messages restent en mémoire : jamais écrits sur le disque. */
import { L, read, type Text } from '#lib/i18n.svelte.ts';
import { analyze, type Analysis } from '#lib/core/analyze.ts';
import { severityLabel, type Severity } from '#lib/core/rules.ts';
import { getContext, setContext } from 'svelte';
import type { BodyCheck, KeyCheck } from '#lib/core/dkim.ts';
import type { DmarcReport, IpOwner, IpReport, SpfReport } from '#lib/core/dns.ts';
import type { Service } from './api.ts';

const PREFS = 'cachet.reglages';
export const MAX_BYTES = 25 * 1024 * 1024;

const list = (s: string) =>
	s
		.toLowerCase()
		.split(/[\s,;]+/)
		.map((x) => x.replace(/^.*@/, ''))
		.filter((x) => x.includes('.'));

/** Réglages d'analyse, communs à tous les onglets. */
class Prefs {
	trusted = $state('');
	watched = $state('');
	/** Qui répond aux questions DNS. « local » : Cachet.exe, seulement s'il sert la page. */
	service = $state<Service>('cloudflare');
	/** Un choix enregistré l'emporte sur le DNS du poste, pris par défaut avec Cachet.exe. */
	serviceChosen = false;
	server = $state(false);
	theme = $state<string>('systeme');

	restore() {
		try {
			const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Record<string, unknown>;
			if (typeof p.trusted === 'string') this.trusted = p.trusted;
			if (typeof p.watched === 'string') this.watched = p.watched;
			if (p.service === 'local' || p.service === 'cloudflare' || p.service === 'google') {
				this.service = p.service;
				this.serviceChosen = true;
			}
			this.theme = localStorage.getItem('cachet.theme') ?? 'systeme';
		} catch {
			/* réglages illisibles ou stockage refusé : valeurs par défaut */
		}
	}
	save() {
		try {
			localStorage.setItem(
				PREFS,
				JSON.stringify({ trusted: this.trusted, watched: this.watched, service: this.service })
			);
		} catch {
			/* stockage refusé : réglages valables pour cette session */
		}
	}
	/** `applyTheme` vient de app.html, exécuté avant le rendu : une seule règle. */
	chooseTheme(theme: string) {
		this.theme = theme;
		try {
			if (theme === 'systeme') localStorage.removeItem('cachet.theme');
			else localStorage.setItem('cachet.theme', theme);
		} catch {
			/* stockage refusé : le thème vaut pour cette page */
		}
		window.applyTheme(theme);
	}
}
export const prefs = new Prefs();
export const themes = () =>
	[
		['systeme', L('System', 'Système')],
		['clair', L('Light', 'Clair')],
		['sombre', L('Dark', 'Sombre')],
		['sepia', L('Sepia', 'Sépia')],
		['contraste', L('High contrast', 'Contraste élevé')]
	] as const;
export const analyse = (input: string | Uint8Array) =>
	analyze(input, { trusted: list(prefs.trusted), watched: list(prefs.watched) });

export type Tool = 'compare' | 'glossary' | 'learn' | 'settings';
export type View = 'summary' | 'details' | 'headers';
export type Section = 'auth' | 'route' | 'content' | 'iocs';
export const toolLabel = (t: Tool) =>
	({
		compare: L('Compare', 'Comparer'),
		glossary: L('Glossary', 'Lexique'),
		learn: L('Learn', 'Comprendre'),
		settings: L('Settings', 'Réglages')
	})[t];
export const viewLabel = (v: View) =>
	({
		summary: L('Summary', 'Résumé'),
		details: L('Details', 'Détails'),
		headers: L('Headers', 'En-têtes')
	})[v];
export const SECTIONS: Section[] = ['auth', 'route', 'content', 'iocs'];
export const sectionLabel = (s: Section) =>
	({
		auth: L('Authentication', 'Authentification'),
		route: L('Route', 'Trajet'),
		content: L('Links and files', 'Liens et fichiers'),
		iocs: L('Indicators', 'Indicateurs')
	})[s];
/** Couleur d'un verdict : « aucun signe » n'est pas vert, ce n'est pas une garantie. */
export const levelOf = (a: Analysis): Severity =>
	a.verdict.level === 'none'
		? 'low'
		: a.verdict.level === 'unverifiable'
			? 'info'
			: a.verdict.level;

export interface Source {
	input: string | Uint8Array;
	label: Text;
}
/** Preuve ouverte : l'élément cliqué, les en-têtes d'où il vient, le passage à surligner. */
export interface Proof {
	key: string;
	rows: number[];
	mark: string;
}

/** Une valeur obtenue, ou la raison de l'échec : jamais une case vide sans explication. */
export type Outcome<T> = { ok: true; value: T } | { ok: false; why: string };
export type LiveKey = KeyCheck & { name: string; domain: string; body: BodyCheck | undefined };
export interface Live {
	service: string;
	ip: Outcome<IpReport> | null;
	owner: Outcome<IpOwner | null> | null;
	spf: Outcome<SpfReport> | null;
	dmarc: Outcome<DmarcReport> | null;
	mx: Outcome<string[]> | null;
	keys: { name: string; result: Outcome<LiveKey> }[];
}
/** Vérification DNS demandée : elle ne vaut que pour cette analyse, dans cette langue. */
export interface DnsRun {
	of: Analysis;
	locale: string;
	/** Absent tant que les réponses ne sont pas arrivées. */
	live: Live | null;
}

let last = 0;
/** Tout ce qu'un onglet doit retrouver quand on y revient, ou quand il change de panneau. */
export class Tab {
	readonly id = ++last;
	/** Accueil, message ou outil. */
	kind = $state<'new' | 'message' | Tool>('new');
	source = $state.raw<Source | null>(null);
	draft = $state('');

	view = $state<View>('summary');
	section = $state<Section>('auth');
	proof = $state.raw<Proof | null>(null);
	/** La preuve tient-elle à côté, ou faut-il l'ouvrir dessous ? (Linked.svelte) */
	side = $state(false);
	/** Constats secondaires dépliés. */
	all = $state(false);
	/** Élément à amener à l'écran au prochain affichage. */
	goal = $state.raw<string | null>(null);
	scroll: Partial<Record<View, number>> = {};

	mode = $state<'grouped' | 'original' | 'raw'>('grouped');
	query = $state('');
	technical = $state(false);
	explained = $state<Record<number, boolean>>({});
	field = $state<number | null>(null);
	/** Sujet affiché en entier dans la barre : second clic sur l'onglet actif. */
	wide = $state(false);
	/** Réponses aux exercices de « Comprendre ». */
	answers = $state<(number | undefined)[]>([]);
	exercise = $state(0);
	/** Question affichée dans le parcours. */
	step = $state(0);
	defang = $state(true);
	/** Dernière vérification DNS : elle reste quand on change de vue ou d'onglet. */
	dns = $state.raw<DnsRun | null>(null);

	left = $state.raw<Source | null>(null);
	right = $state.raw<Source | null>(null);
	drafts = $state({ left: '', right: '' });
	onlyDiff = $state(true);
	target = $state('');
	dmarc = $state({
		from: 'example.com',
		spf: 'pass',
		spfDomain: 'mail.example.com',
		dkim: 'pass',
		dkimDomain: 'platform.com',
		policy: 'reject'
	});

	analysis: Analysis | null = $derived(this.source ? analyse(this.source.input) : null);

	/** Les deux messages comparés, analysés. */
	pair = $derived({
		left: this.left ? analyse(this.left.input) : null,
		right: this.right ? analyse(this.right.input) : null
	});
	/** Nom d'un message comparé : son objet, sinon d'où il vient. */
	named(at: 'left' | 'right'): string {
		const source = this[at];
		return source ? this.pair[at]?.subject || read(source.label) : '';
	}

	constructor(kind: Tab['kind'] = 'new') {
		this.kind = kind;
	}
	get tool(): Tool | null {
		return this.kind === 'new' || this.kind === 'message' ? null : this.kind;
	}
	get title(): string {
		if (this.tool) return toolLabel(this.tool);
		if (!this.source) return L('New message', 'Nouveau message');
		return this.analysis?.subject || read(this.source.label);
	}
	/** Ce que l'onglet montre, sous son titre. */
	get place(): string {
		if (this.left && this.right) return `A ${this.named('left')} · B ${this.named('right')}`;
		if (!this.analysis?.message.headers.length) return '';
		return this.view === 'details' ? sectionLabel(this.section) : viewLabel(this.view);
	}
	get verdict(): string {
		const a = this.analysis;
		return a?.message.headers.length ? a.verdict.title : '';
	}

	open(input: string | Uint8Array, label: Text) {
		this.kind = 'message';
		this.source = { input, label };
		this.draft = '';
		this.view = 'summary';
		this.proof = null;
	}
	show(view: View) {
		this.view = view;
		this.proof = null;
		this.field = null;
	}
	jump(section: Section) {
		if (this.view !== 'details') this.show('details');
		this.section = section;
		this.goal = `[data-section="${section}"]`;
	}
	/** Ouvre la vue des en-têtes sur un champ. */
	reveal(index: number) {
		this.show('headers');
		this.query = '';
		this.mode = 'grouped';
		this.technical = true;
		this.field = index;
		this.goal = `[data-field="${index}"]`;
	}
	/** Ouvre le résumé sur un constat, avec sa preuve. */
	explain(index: number) {
		const f = this.analysis?.findings[index];
		if (!f) return;
		this.show('summary');
		if (!this.analysis || !split(this.analysis).main.some(([, i]) => i === index)) this.all = true;
		this.proof = proofOf(this.analysis!, index);
		this.goal = `[data-item="f${index}"]`;
	}
	toggle(proof: Proof) {
		this.proof = this.proof?.key === proof.key ? null : proof;
	}
	/** Attribut `data-on` d'un élément dont la preuve est ouverte. */
	on(key: string) {
		return this.proof?.key === key ? '' : undefined;
	}
	copy(): Tab {
		const t = new Tab(this.kind);
		t.source = this.source;
		t.view = this.view === 'summary' ? 'details' : 'summary';
		return t;
	}
}

/** Constats à lire d'abord : tout ce qui est critique ou élevé, complété par du moyen. */
export function split(a: Analysis) {
	const all = a.findings.map((f, i) => [f, i] as const);
	const serious = all.filter(([f]) => f.severity === 'critical' || f.severity === 'high');
	const medium = all.filter(([f]) => f.severity === 'medium');
	const main = [...serious, ...medium.slice(0, Math.max(0, 4 - serious.length))];
	const rest = all.filter((x) => !main.includes(x));
	const counts = (['medium', 'low', 'info'] as const)
		.map((s) => [s, rest.filter(([f]) => f.severity === s).length] as const)
		.filter(([, n]) => n)
		.map(([s, n]) => `${n} ${severityLabel(s).toLowerCase()}`)
		.join(', ');
	return { main, rest, counts };
}
export function proofOf(a: Analysis, index: number): Proof {
	const f = a.findings[index]!;
	return {
		key: `f${index}`,
		rows: f.evidence
			.flatMap((e) => (e.header === null ? [] : [e.header]))
			.filter((h, i, all) => all.indexOf(h) === i),
		mark: /^(spf|dkim|dmarc)/.test(f.id) ? `${f.id.split('-')[0]}=` : ''
	};
}

class Workspace {
	tabs = $state<Tab[]>([]);
	/** Onglets affichés : un, ou deux côte à côte. */
	shown = $state<number[]>([]);
	/** Panneau actif, 0 ou 1. */
	focus = $state(0);
	/** Largeur du panneau de gauche, en %. */
	cut = $state(50);
	/** Changer de panneau n'ajoute pas d'étape à l'historique. */
	quiet = false;

	get current(): Tab | undefined {
		return this.find(this.shown[this.focus]);
	}
	get messages(): Tab[] {
		return this.tabs.filter((t) => t.analysis?.message.headers.length);
	}
	find(id: number | undefined) {
		return this.tabs.find((t) => t.id === id);
	}
	add(tab: Tab, after?: Tab): Tab {
		const at = after ? this.tabs.findIndex((t) => t.id === after.id) + 1 : this.tabs.length;
		this.tabs.splice(at, 0, tab);
		return this.tabs[at]!;
	}
	activate(tab: Tab) {
		const at = this.shown.indexOf(tab.id);
		if (at >= 0) this.focus = at;
		else if (this.shown.length) this.shown[this.focus] = tab.id;
		else this.shown = [tab.id];
	}
	focusPane(index: number) {
		if (index === this.focus) return;
		this.quiet = true;
		this.focus = index;
	}
	/** Un seul accueil à la fois. */
	blank() {
		this.activate(this.tabs.find((t) => t.kind === 'new') ?? this.add(new Tab()));
	}
	openTool(tool: Tool, target = '', beside = false) {
		const tab = this.tabs.find((t) => t.kind === tool) ?? this.add(new Tab(tool), this.current);
		if (target) tab.target = target;
		// Comparer part du message qu'on lisait.
		if (tool === 'compare' && !tab.left && !tab.right && this.current?.analysis)
			tab.right = this.current.source;
		if (beside) this.beside(tab);
		else this.activate(tab);
	}
	/** Plusieurs fichiers : un onglet chacun. */
	openAll(files: Source[], into?: Tab) {
		let first: Tab | undefined;
		for (const f of files) {
			const blank = into?.kind === 'new' ? into : this.tabs.find((t) => t.kind === 'new');
			const tab = blank ?? this.add(new Tab());
			tab.open(f.input, f.label);
			first ??= tab;
		}
		if (first) this.activate(first);
	}
	/** Change la place d'un onglet ; deux panneaux ouverts gardent l'ordre de la barre. */
	move(id: number, to: number) {
		const from = this.tabs.findIndex((t) => t.id === id);
		if (from < 0 || to < 0 || to >= this.tabs.length || from === to) return;
		this.tabs.splice(to, 0, ...this.tabs.splice(from, 1));
		if (this.shown.length < 2) return;
		const active = this.shown[this.focus]!;
		this.shown = this.tabs.filter((t) => this.shown.includes(t.id)).map((t) => t.id);
		this.focus = this.shown.indexOf(active);
	}
	beside(tab: Tab) {
		if (this.shown.length > 1) {
			if (!this.shown.includes(tab.id)) this.shown[1 - this.focus] = tab.id;
		} else if (this.shown[0] === tab.id) {
			const at = this.tabs.findIndex((t) => t.id === tab.id);
			const other = this.tabs[at + 1] ?? this.tabs[at - 1];
			if (!other) return this.duplicate(tab);
			this.shown = [other.id, tab.id];
		} else this.shown = [this.shown[0]!, tab.id];
		this.focus = this.shown.indexOf(tab.id);
	}
	/** Rôle d'un message dans la comparaison affichée, pour le repérer dans la barre. */
	role(tab: Tab): ('left' | 'right')[] {
		const input = tab.source?.input;
		if (!input) return [];
		const views = this.shown.map((id) => this.find(id)).filter((t) => t?.kind === 'compare');
		return (['left', 'right'] as const).filter((at) => views.some((t) => t?.[at]?.input === input));
	}
	/** Les deux messages affichés, s'ils sont comparables. */
	get pair(): [Tab, Tab] | null {
		const [a, b] = this.shown.map((id) => this.find(id));
		return a?.analysis && b?.analysis && a.source?.input !== b.source?.input ? [a, b] : null;
	}
	comparePair() {
		if (!this.pair) return;
		const [a, b] = this.pair;
		const tab = this.tabs.find((t) => t.kind === 'compare') ?? this.add(new Tab('compare'), b);
		tab.left = a.source;
		tab.right = b.source;
		this.shown = [tab.id];
		this.focus = 0;
	}
	duplicate(tab: Tab) {
		const twin = this.add(tab.kind === 'message' ? tab.copy() : new Tab(), tab);
		this.shown = [tab.id, twin.id];
		this.focus = 1;
	}
	toggleSplit() {
		const tab = this.current;
		if (!tab) return;
		if (this.shown.length > 1) return this.closePane(1 - this.focus);
		const at = this.tabs.findIndex((t) => t.id === tab.id);
		const other = this.tabs[at + 1] ?? this.tabs[at - 1];
		if (!other) return this.duplicate(tab);
		// Même ordre à l'écran que dans la barre.
		this.shown = this.tabs.filter((t) => t === tab || t === other).map((t) => t.id);
		this.focus = this.shown.indexOf(other.id);
	}
	/** Ferme un panneau ; son onglet reste ouvert. */
	closePane(index: number) {
		this.shown = this.shown.filter((_, i) => i !== index);
		this.focus = 0;
	}
	close(tab: Tab) {
		const at = this.tabs.findIndex((t) => t.id === tab.id);
		this.tabs.splice(at, 1);
		if (!this.tabs.length) this.add(new Tab());
		const pane = this.shown.indexOf(tab.id);
		if (pane < 0) return;
		if (this.shown.length > 1) this.closePane(pane);
		else this.shown = [this.tabs[Math.min(at, this.tabs.length - 1)]!.id];
	}
	/** Suit l'adresse : lien direct, bouton Précédent, rechargement. */
	follow(route: string, target: string) {
		if (route !== '/') return this.openTool(route.slice(1) as Tool, target);
		if (this.current && !this.current.tool) return;
		const shown = this.shown.map((id) => this.find(id)).find((t) => t && !t.tool);
		this.activate(shown ?? this.tabs.findLast((t) => !t.tool) ?? this.add(new Tab()));
	}
}
export const workspace = new Workspace();

const KEY = Symbol('tab');
export const provideTab = (tab: () => Tab) => setContext(KEY, tab);
/** Onglet du panneau où se trouve le composant. */
export const useTab = () => getContext<() => Tab>(KEY)();
