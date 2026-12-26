<script lang="ts">
	import { i18n, L, type Locale } from '#lib/i18n.svelte.ts';
	import '../app.css';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { hasServer, openedFile, quit } from '#lib/ui/api.ts';
	import { decodeFile, readFiles } from '#lib/ui/files.ts';
	import { SEVERITY_DOT } from '#lib/ui/labels.ts';
	import Letter from '#lib/ui/Letter.svelte';
	import Mark from '#lib/ui/Mark.svelte';
	import Menu from '#lib/ui/Menu.svelte';
	import Pane from '#lib/ui/Pane.svelte';
	import {
		levelOf,
		prefs,
		themes,
		toolLabel,
		workspace,
		type Tool
	} from '#lib/ui/workspace.svelte.ts';
	import {
		Check,
		ChevronDown,
		Columns2,
		GitCompareArrows,
		Menu as Bars,
		Palette,
		Plus,
		X
	} from '@lucide/svelte';
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';

	let { children }: { children: Snippet } = $props();
	let main = $state<HTMLElement>();
	/** Page en ligne : on propose le fichier, publié à côté d'elle. Inutile quand on l'a déjà ouvert. */
	const online = $derived(location.protocol.startsWith('http') && !prefs.server);
	let stopped = $state(false);
	const TOOLS: Tool[] = ['compare', 'glossary', 'learn', 'settings'];
	/** En dessous, un seul panneau : deux seraient illisibles. */
	const wide = new MediaQuery('min-width: 60rem');
	const panes = $derived(
		workspace.shown.length > 1 && !wide.current
			? [workspace.shown[workspace.focus]!]
			: workspace.shown
	);
	const current = $derived(workspace.current);
	let dragged = $state<number | null>(null);
	let problem = $state('');

	onMount(() => {
		i18n.restore();
		prefs.restore();
		void server();
	});
	/** Page servie par Cachet.exe : son DNS répond, et il a pu recevoir un fichier. */
	async function server() {
		if (!(await hasServer())) return;
		prefs.server = true;
		if (!prefs.serviceChosen) prefs.service = 'local';
		const token = new URLSearchParams(location.search).get('ouvrir');
		if (!token) return;
		// Jeton à usage unique : il ne doit pas revenir au rechargement.
		history.replaceState(history.state, '', location.pathname + location.hash);
		const bytes = await openedFile(token);
		const r = bytes && decodeFile(bytes);
		if (!r)
			problem = L(
				'The file handed over is no longer available. Open it from this page.',
				"Le fichier transmis n'est plus disponible. L'ouvrir depuis cette page."
			);
		else if ('error' in r) problem = r.error;
		else
			workspace.openAll(
				r.inputs.map((input) => ({
					input,
					label: () => L('File opened with Cachet', 'Fichier ouvert avec Cachet')
				}))
			);
	}

	// L'adresse suit l'onglet actif, et l'onglet actif suit l'adresse.
	afterNavigate(() => {
		workspace.follow(page.route.id ?? '/', decodeURIComponent(page.url.hash.split('#')[2] ?? ''));
	});
	$effect(() => {
		const tool = current?.tool;
		if (!current) return;
		untrack(() => {
			const want = `/${tool ?? ''}`;
			const target = tool === 'glossary' && current.target ? `#${current.target}` : '';
			if (page.route.id !== want)
				void goto(`#${want}${target}`, {
					replace: workspace.quiet,
					reset: false
				});
			workspace.quiet = false;
		});
	});
	// L'onglet actif reste visible dans la barre.
	$effect(() => {
		const id = current?.id;
		void tick().then(() =>
			document
				.querySelector(`[data-tab="${id}"]`)
				?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		);
	});

	/** Le # sert aux pages : le lien d'évitement déplace le focus lui-même. */
	function skip(e: MouseEvent) {
		e.preventDefault();
		main?.focus();
	}
	const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
	/** Un fichier lâché n'importe où s'ouvre dans un onglet, au lieu de remplacer la page. */
	async function drop(e: DragEvent) {
		if (e.defaultPrevented || !carriesFiles(e)) return;
		e.preventDefault();
		const r = await readFiles([...e.dataTransfer!.files]);
		problem = r.errors.join(' ');
		workspace.openAll(r.sources);
	}
	/** Onglet glissé au-dessus d'un autre : il prend sa place une fois son milieu dépassé. */
	function hover(e: DragEvent & { currentTarget: HTMLElement }, to: number) {
		if (dragged === null) return;
		e.preventDefault();
		const from = workspace.tabs.findIndex((t) => t.id === dragged);
		const box = e.currentTarget.getBoundingClientRect();
		const past = e.clientX > box.left + box.width / 2;
		if (from !== to && past === from < to) workspace.move(dragged, to);
	}
	/** Même chose au clavier : Ctrl + Maj + flèche sur un onglet. */
	async function shift(e: KeyboardEvent & { currentTarget: HTMLElement }, id: number, at: number) {
		const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
		if (!step || !e.ctrlKey || !e.shiftKey) return;
		e.preventDefault();
		const button = e.currentTarget;
		workspace.move(id, at + step);
		await tick();
		button.focus();
	}
	const resize = (x: number) => (workspace.cut = Math.min(70, Math.max(30, x)));
	const action =
		'flex h-9 items-center gap-2 rounded-md px-2.5 text-sm font-medium text-side-muted hover:bg-side-hover hover:text-side-ink aria-expanded:bg-side-hover aria-expanded:text-side-ink aria-pressed:bg-side-hover aria-pressed:text-side-ink';
	const LANGUAGES: [Locale, string][] = [
		['en', 'English'],
		['fr', 'Français']
	];
</script>

<svelte:head>
	<title>
		{current && (current.tool || current.analysis)
			? `${current.verdict || current.title} · Cachet`
			: L('Cachet, email header reader', "Cachet, lecteur d'en-têtes")}
	</title>
</svelte:head>
<svelte:window ondragover={(e) => carriesFiles(e) && e.preventDefault()} ondrop={drop} />

<a
	href="#contenu"
	onclick={skip}
	class="no-print fixed top-2 left-2 z-50 btn -translate-y-20 btn-main focus:translate-y-0"
>
	{L('Skip to content', 'Aller au contenu')}
</a>
<div class="app flex h-dvh flex-col overflow-clip">
	<header
		class="no-print relative z-30 flex shrink-0 side flex-wrap items-end gap-x-4 px-4 pt-1.5 sm:flex-nowrap"
	>
		<button
			class="-mt-1.5 flex h-[3.125rem] shrink-0 items-center gap-2.5 font-display text-2xl leading-none font-semibold"
			title={L('New message', 'Nouveau message')}
			onclick={() => workspace.blank()}
		>
			<Mark size={28} tile /> Cachet
		</button>
		<!-- Onglets : un groupe de boutons, chacun avec sa croix. -->
		<nav
			aria-label={L('Open tabs', 'Onglets ouverts')}
			class="flex min-w-0 max-sm:order-3 max-sm:w-full"
		>
			<ul class="tabs flex min-w-0 overflow-x-auto">
				{#each workspace.tabs as tab, at (tab.id)}
					{const shown = $derived(panes.includes(tab.id))}
					{const a = $derived(tab.verdict ? tab.analysis : null)}
					{const role = $derived(workspace.role(tab))}
					<li
						data-tab={tab.id}
						draggable="true"
						class={[
							'relative flex h-11 items-center rounded-t-lg after:absolute after:right-0 after:h-5 after:w-px after:bg-side-line',
							tab.wide && shown
								? 'w-max max-w-[min(44rem,80vw)] shrink-0'
								: 'w-56 min-w-36 max-sm:w-44 max-sm:shrink-0',
							shown
								? 'bg-side-on text-side-on-ink'
								: 'text-side-muted hover:bg-side-hover hover:text-side-ink',
							shown &&
								panes.length > 1 &&
								current?.id === tab.id &&
								'shadow-[inset_0_3px_var(--accent)]',
							role.length && 'bg-side-hover text-side-ink shadow-[inset_0_-3px_var(--accent)]',
							dragged === tab.id && 'opacity-60'
						]}
						ondragstart={(e) => {
							e.dataTransfer?.setData('text/plain', '');
							// Chrome annule le glissement si la page change pendant l'événement.
							setTimeout(() => (dragged = tab.id));
						}}
						ondragover={(e) => hover(e, at)}
						ondrop={(e) => dragged !== null && e.preventDefault()}
						ondragend={() => (dragged = null)}
						onauxclick={(e) => e.button === 1 && workspace.close(tab)}
					>
						<button
							class="flex h-full min-w-0 flex-1 items-center gap-2.5 pl-3 text-left leading-tight"
							aria-current={current?.id === tab.id ? 'true' : undefined}
							aria-keyshortcuts="Control+Shift+ArrowLeft Control+Shift+ArrowRight"
							onkeydown={(e) => shift(e, tab.id, at)}
							title={current?.id === tab.id && a
								? tab.wide
									? L(`${tab.title}\nClick to shorten`, `${tab.title}\nCliquer pour réduire`)
									: L(
											`${tab.title}\nClick for the full subject`,
											`${tab.title}\nCliquer pour voir l'objet entier`
										)
								: tab.title}
							onclick={() => {
								if (current?.id === tab.id) tab.wide = !tab.wide;
								else workspace.activate(tab);
							}}
						>
							{#if a}<span class={['size-2.5 shrink-0 rounded-full', SEVERITY_DOT[levelOf(a)]]}
								></span>{/if}
							{#each role as side (side)}<Letter {side} />{/each}
							<span class="min-w-0">
								<span
									class={[
										'text-sm font-semibold',
										tab.wide && shown ? 'line-clamp-2 break-words' : 'block truncate'
									]}
								>
									{tab.title}
								</span>
								{#if tab.place && !(tab.wide && shown && a)}<span class="block truncate text-xs">
										{tab.place}
									</span>{/if}
							</span>
							{#if a}<span class="sr-only">{a.verdict.title}</span>{/if}
						</button>
						<button
							class="mr-1.5 grid size-7 shrink-0 place-items-center rounded-sm hover:bg-accent-soft hover:text-ink"
							aria-label={L(`Close ${tab.title}`, `Fermer ${tab.title}`)}
							onclick={() => workspace.close(tab)}
						>
							<X size={15} />
						</button>
					</li>
				{/each}
			</ul>
			<button
				class="grid h-11 w-10 shrink-0 place-items-center rounded-t-lg text-side-muted hover:bg-side-hover hover:text-side-ink"
				aria-label={L('New message', 'Nouveau message')}
				title={L('New message', 'Nouveau message')}
				onclick={() => workspace.blank()}
			>
				<Plus size={18} />
			</button>
		</nav>
		<div class="-mt-1.5 ml-auto flex h-[3.125rem] shrink-0 items-center gap-1.5">
			{#if wide.current && workspace.pair}
				<button
					class={action}
					title={L(
						'Line up both messages and highlight what differs',
						'Aligner les deux messages et surligner ce qui diffère'
					)}
					onclick={() => workspace.comparePair()}
				>
					<GitCompareArrows size={16} />{L('Compare', 'Comparer')}
				</button>
			{/if}
			{#if wide.current}
				<button
					class={action}
					aria-pressed={workspace.shown.length > 1}
					title={L(
						'Show two tabs. You can also drag a tab to the right half.',
						'Afficher deux onglets. On peut aussi glisser un onglet sur la moitié droite.'
					)}
					onclick={() => workspace.toggleSplit()}
				>
					<Columns2 size={16} />{L('Side by side', 'Côte à côte')}
				</button>
			{/if}
			{#if wide.current}<span class="mx-1.5 h-5 w-px bg-side-line"></span>{/if}
			<Menu
				label={`${L('Interface language', "Langue de l'interface")} ${i18n.locale.toUpperCase()}`}
				class={action}
			>
				{#snippet face()}{i18n.locale.toUpperCase()}<ChevronDown size={14} />{/snippet}
				{#each LANGUAGES as [value, name] (value)}
					<li>
						<button
							lang={value}
							aria-current={i18n.locale === value ? 'true' : undefined}
							onclick={() => i18n.set(value)}
						>
							<span class="flex items-center justify-between gap-4">
								{name}{#if i18n.locale === value}<Check size={16} />{/if}
							</span>
						</button>
					</li>
				{/each}
			</Menu>
			<Menu label={L('Theme', 'Thème')} title={L('Theme', 'Thème')} class={action}>
				{#snippet face()}<Palette size={17} />{/snippet}
				{#each themes() as [value, name] (value)}
					<li>
						<button
							aria-current={prefs.theme === value ? 'true' : undefined}
							onclick={() => prefs.chooseTheme(value)}
						>
							<span class="flex items-center justify-between gap-4">
								{name}{#if prefs.theme === value}<Check size={16} />{/if}
							</span>
						</button>
					</li>
				{/each}
			</Menu>
			<Menu label={L('Tools', 'Outils')} class={action}>
				{#snippet face()}<Bars size={16} />{L('Tools', 'Outils')}{/snippet}
				{#each TOOLS as tool (tool)}
					<li>
						<a
							href="#/{tool}"
							data-sveltekit-reset="false"
							aria-current={current?.tool === tool ? 'page' : undefined}
						>
							{toolLabel(tool)}
						</a>
					</li>
				{/each}
				{#if prefs.server}
					<li class="mt-1 border-t border-line pt-1">
						<button onclick={async () => (stopped = await quit())}>
							{L('Quit Cachet', 'Quitter Cachet')}
						</button>
					</li>
				{/if}
				{#if online}
					<li class="mt-1 border-t border-line pt-1">
						<a
							href="Cachet.html"
							download
							title={L(
								'Same page as a single file, for offline use',
								'La même page en un seul fichier, pour un usage hors ligne'
							)}
						>
							{L('Download', 'Télécharger')}
						</a>
					</li>
					<li>
						<a
							href="https://github.com/me02329/Cachet/releases/latest"
							target="_blank"
							rel="noreferrer"
							title={L(
								'The same page in a small program that uses the DNS of your computer',
								'La même page dans un petit programme qui utilise le DNS de votre poste'
							)}
						>
							{L('Windows program', 'Programme Windows')}
						</a>
					</li>
				{/if}
			</Menu>
		</div>
	</header>
	{#if stopped}
		<p role="status" class="no-print bg-low px-4 py-2 font-medium">
			{L(
				'Cachet.exe is stopped. This page still works, except for the DNS of this computer. You can close it.',
				'Cachet.exe est arrêté. Cette page marche encore, sauf le DNS de ce poste. Vous pouvez la fermer.'
			)}
		</p>
	{/if}
	{#if problem}
		<p
			role="alert"
			class="no-print flex items-center gap-3 bg-crit px-4 py-2 font-medium text-crit-ink"
		>
			<span class="mr-auto">{problem}</span>
			<button class="p-1" aria-label={L('Close', 'Fermer')} onclick={() => (problem = '')}>
				<X size={16} />
			</button>
		</p>
	{/if}
	<main
		id="contenu"
		bind:this={main}
		tabindex="-1"
		class="panes relative grid min-h-0 flex-1 outline-none"
		style:grid-template-columns={panes.length > 1
			? `minmax(0, ${workspace.cut}fr) 7px minmax(0, ${100 - workspace.cut}fr)`
			: 'minmax(0, 1fr)'}
	>
		{#each panes as id, i (id)}
			{const tab = $derived(workspace.find(id))}
			{#if i}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
				<div
					class="no-print cursor-col-resize touch-none bg-line hover:bg-accent focus-visible:bg-accent"
					role="separator"
					tabindex="0"
					aria-orientation="vertical"
					aria-label={L('Width of the panes', 'Largeur des panneaux')}
					aria-valuenow={Math.round(workspace.cut)}
					aria-valuemin="30"
					aria-valuemax="70"
					onkeydown={(e) => {
						if (e.key === 'ArrowLeft') resize(workspace.cut - 3);
						if (e.key === 'ArrowRight') resize(workspace.cut + 3);
					}}
					onpointerdown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
					onpointermove={(e) => {
						if (e.currentTarget.hasPointerCapture(e.pointerId))
							resize((e.clientX / innerWidth) * 100);
					}}
				></div>
			{/if}
			{#if tab}<Pane
					{tab}
					index={panes.length > 1 ? i : workspace.focus}
					double={panes.length > 1}
				/>{/if}
		{/each}
		{#if dragged !== null && wide.current}
			<div
				class="absolute inset-y-0 right-0 z-30 grid w-1/2 place-items-center border-2 border-dashed border-accent bg-accent-soft/85 font-display text-2xl font-semibold"
				role="presentation"
				ondragover={(e) => e.preventDefault()}
				ondrop={(e) => {
					e.preventDefault();
					const tab = workspace.find(dragged!);
					dragged = null;
					if (tab) workspace.beside(tab);
				}}
			>
				{L('Show beside', 'Afficher à côté')}
			</div>
		{/if}
	</main>
</div>
{@render children()}
