/** État partagé entre les pages. Le message reste en mémoire : jamais écrit sur le disque. */
import type { Text } from '#lib/i18n.svelte.ts';
import { analyze, type Analysis } from '#lib/core/analyze.ts';
import { tick } from 'svelte';

const PREFS = 'cachet.reglages';
export const MAX_BYTES = 25 * 1024 * 1024;

const list = (s: string) =>
	s
		.toLowerCase()
		.split(/[\s,;]+/)
		.map((x) => x.replace(/^.*@/, ''))
		.filter((x) => x.includes('.'));

class Session {
	/** Texte collé ou octets d'un fichier. */
	input = $state.raw<string | Uint8Array | null>(null);
	label = $state.raw<Text>('');
	trusted = $state('');
	watched = $state('');
	/** Version de l'exécutable, null s'il ne répond pas. */
	app = $state<string | null>(null);
	/** Onglet affiché ; les en-têtes d'abord. */
	view = $state('champs');
	/** En-tête mis en évidence dans la liste annotée. */
	focus = $state<number | null>(null);

	/** Constat à mettre en avant à l'ouverture de la vue. */
	wanted = $state<string | null>(null);

	analysis: Analysis | null = $derived(
		this.input === null
			? null
			: analyze(this.input, { trusted: list(this.trusted), watched: list(this.watched) })
	);

	open(input: string | Uint8Array, label: Text) {
		this.input = input;
		this.label = label;
		this.view = 'champs';
		this.focus = null;
	}
	close() {
		this.input = null;
		this.label = '';
		this.focus = null;
	}
	show(view: string, wanted: string | null = null) {
		this.wanted = wanted;
		this.focus = null;
		this.view = view;
	}
	/** Ouvre la vue des en-têtes sur un champ. */
	async reveal(index: number) {
		this.show('champs');
		await tick();
		this.focus = index;
	}
	restore() {
		try {
			const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Record<string, unknown>;
			if (typeof p.trusted === 'string') this.trusted = p.trusted;
			if (typeof p.watched === 'string') this.watched = p.watched;
		} catch {
			/* réglages illisibles ou stockage refusé : valeurs par défaut */
		}
	}
	save() {
		try {
			localStorage.setItem(PREFS, JSON.stringify({ trusted: this.trusted, watched: this.watched }));
		} catch {
			/* stockage refusé : réglages valables pour cette session */
		}
	}
}
export const session = new Session();
