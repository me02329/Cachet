<script lang="ts">
	import { L, read } from '#lib/i18n.svelte.ts';
	import { toJson, toMarkdown } from '#lib/core/extract.ts';
	import { CopyPlus, Download, X } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import Compare from './Compare.svelte';
	import Details from './Details.svelte';
	import { download } from './files.ts';
	import Glossary from './Glossary.svelte';
	import HeaderSheet from './HeaderSheet.svelte';
	import Home from './Home.svelte';
	import { SEVERITY_FILL, SEVERITY_INK } from './labels.ts';
	import Learn from './Learn.svelte';
	import Menu from './Menu.svelte';
	import Settings from './Settings.svelte';
	import Summary from './Summary.svelte';
	import {
		levelOf,
		provideTab,
		viewLabel,
		workspace,
		type Section,
		type Tab,
		type View
	} from './workspace.svelte.ts';

	/** Un onglet affiché. Monté à neuf pour chaque onglet : tout l'état à garder est dans `tab`. */
	let { tab, index, double }: { tab: Tab; index: number; double: boolean } = $props();
	provideTab(() => tab);
	const a = $derived(tab.analysis);
	const readable = $derived(!!a?.message.headers.length);
	const active = $derived(workspace.focus === index);
	const VIEWS: View[] = ['summary', 'details', 'headers'];
	let scroller = $state<HTMLElement>();
	/** Un saut demandé fixe la rubrique ; le défilement qu'il provoque ne la change pas. */
	let still = 0;

	$effect(() => {
		const { view, goal } = tab;
		void tab.source;
		void tick().then(() => {
			if (!scroller) return;
			if (!goal) {
				if (untrack(() => tab.goal) === null && scroller.dataset.shown !== shownKey())
					scroller.scrollTop = tab.scroll[view] ?? 0;
				scroller.dataset.shown = shownKey();
				return;
			}
			const el = scroller.querySelector<HTMLElement>(goal);
			still = performance.now() + 200;
			el?.scrollIntoView({ block: goal.startsWith('[data-section') ? 'start' : 'center' });
			if (goal.startsWith('[data-field'))
				el?.querySelector('button')?.focus({ preventScroll: true });
			tab.scroll[view] = scroller.scrollTop;
			scroller.dataset.shown = shownKey();
			tab.goal = null;
		});
	});
	const shownKey = () => `${tab.id} ${tab.view}`;

	function scrolled() {
		if (!scroller) return;
		tab.scroll[tab.view] = scroller.scrollTop;
		if (tab.view !== 'details' || performance.now() < still) return;
		const all = [...scroller.querySelectorAll<HTMLElement>('[data-section]')];
		const line = scroller.getBoundingClientRect().top + 140;
		const bottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
		const at = bottom
			? all.at(-1)
			: (all.findLast((x) => x.getBoundingClientRect().top < line) ?? all[0]);
		if (at) tab.section = at.dataset.section as Section;
	}
	const stamp = () => new Date().toISOString().slice(0, 10);
	const icon =
		'flex h-9 items-center gap-1.5 rounded-sm px-2 text-sm text-muted hover:bg-sunken hover:text-ink';
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class={['@container flex min-h-0 min-w-0 flex-col', !active && 'print:hidden']}
	data-pane={index}
	onpointerdown={() => workspace.focusPane(index)}
	onfocusin={() => workspace.focusPane(index)}
>
	{#if readable || double}
		<div
			class={[
				'no-print flex shrink-0 items-center gap-1 border-b border-line px-4 @3xl:px-6',
				double && active && 'shadow-[inset_0_2px_var(--accent)]'
			]}
		>
			{#if readable}
				<nav
					aria-label={L(`Views of ${tab.title}`, `Vues de ${tab.title}`)}
					class="mr-auto flex min-w-0 gap-4 @2xl:gap-6"
				>
					{#each VIEWS as v (v)}
						<button
							class={[
								'border-b-2 py-2.5 whitespace-nowrap',
								tab.view === v
									? 'border-accent font-semibold text-ink'
									: 'border-transparent font-medium text-muted hover:text-ink'
							]}
							aria-current={tab.view === v ? 'true' : undefined}
							onclick={() => tab.show(v)}
						>
							{viewLabel(v)}
						</button>
					{/each}
				</nav>
				<button
					class={[icon, 'max-lg:hidden']}
					aria-label={L('Duplicate', 'Dupliquer')}
					title={L(
						'Open another view of this message beside this one',
						'Ouvrir une autre vue de ce message à côté'
					)}
					onclick={() => workspace.duplicate(tab)}
				>
					<CopyPlus size={16} /><span class="hidden @3xl:inline">
						{L('Duplicate', 'Dupliquer')}
					</span>
				</button>
				<Menu label={L('Export', 'Exporter')} class={icon}>
					{#snippet face()}
						<Download size={16} /><span class="hidden @3xl:inline">{L('Export', 'Exporter')}</span>
					{/snippet}
					<li>
						<button
							onclick={() => void navigator.clipboard.writeText(toMarkdown(a!)).catch(() => {})}
						>
							{L('Copy the report', 'Copier le rapport')}
						</button>
					</li>
					<li>
						<button
							onclick={() => download(`cachet-${stamp()}.md`, 'text/markdown', toMarkdown(a!))}
						>
							Markdown
						</button>
					</li>
					<li>
						<button
							onclick={() => download(`cachet-${stamp()}.json`, 'application/json', toJson(a!))}
						>
							JSON
						</button>
					</li>
					<li>
						<button onclick={() => setTimeout(() => window.print())}>
							{L('Print', 'Imprimer')}
						</button>
					</li>
				</Menu>
			{:else}<p class="mr-auto py-2.5 font-semibold">{tab.title}</p>{/if}
			{#if double}
				<button
					class={icon}
					aria-label={L('Close this pane', 'Fermer ce panneau')}
					title={L('Close this pane, keep the tab', "Fermer ce panneau, garder l'onglet")}
					onclick={(e) => {
						e.stopPropagation();
						workspace.closePane(index);
					}}
				>
					<X size={16} />
				</button>
			{/if}
		</div>
	{/if}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		bind:this={scroller}
		data-scroller
		role="region"
		tabindex="0"
		aria-label={tab.title}
		class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto outline-offset-[-2px]"
		onscroll={scrolled}
	>
		<div class="mx-auto max-w-[74rem] px-4 pt-6 pb-16 @3xl:px-6">
			{#if tab.kind === 'new'}<Home />
			{:else if tab.kind === 'compare'}<Compare />
			{:else if tab.kind === 'glossary'}<Glossary />
			{:else if tab.kind === 'learn'}<Learn />
			{:else if tab.kind === 'settings'}<Settings />
			{:else if !a || !readable}
				<h1 class="text-4xl">{L('No readable field', 'Aucun champ lisible')}</h1>
				<p class="mt-1 mb-4 text-muted">
					{read(tab.source?.label ?? '')}{L(
						': no email headers in it.',
						" : pas d'en-têtes de courriel."
					)}
				</p>
				<button class="btn btn-main" onclick={() => (tab.kind = 'new')}>
					{L('Choose another message', 'Choisir un autre message')}
				</button>
			{:else if tab.view === 'summary'}<Summary {a} />
			{:else}
				{const level = $derived(levelOf(a))}
				<div class="mb-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<button
						class={[
							'px-2 py-0.5 font-display text-lg font-semibold',
							SEVERITY_FILL[level],
							SEVERITY_INK[level]
						]}
						title={L('Back to the summary', 'Revenir au résumé')}
						onclick={() => tab.show('summary')}
					>
						{a.verdict.title}
					</button>
					<h1 class="min-w-0 font-sans text-base break-words">
						{a.subject || L('(no subject)', '(sans objet)')}
					</h1>
				</div>
				{#if tab.view === 'details'}<Details {a} />{:else}<HeaderSheet {a} />{/if}
			{/if}
		</div>
	</div>
</div>
