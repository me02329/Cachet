<script lang="ts">
	import { i18n, L, type Locale } from '#lib/i18n.svelte.ts';
	import '../app.css';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { quit, status } from '#lib/ui/api.ts';
	import Mark from '#lib/ui/Mark.svelte';
	import { session } from '#lib/ui/session.svelte.ts';
	import { Power } from '@lucide/svelte';
	import { onMount, type Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
	let theme = $state<string>('systeme');
	let stopped = $state(false);

	const links = $derived([
		['/compare', L('Compare', 'Comparer')],
		['/glossary', L('Glossary', 'Lexique')],
		['/learn', L('Learn', 'Comprendre')]
	] as const);

	const home = $derived(page.url.pathname === '/');
	const views = $derived.by((): [string, string, number][] => {
		const a = session.analysis;
		if (!a?.message.headers.length) return [];
		return [
			['champs', L('Headers', 'En-têtes'), 0],
			['constats', L('Findings', 'Constats'), a.findings.length],
			['authentification', L('Authentication', 'Authentification'), 0],
			['trajet', L('Route', 'Trajet'), a.route.hops.length],
			[
				'contenu',
				L('Links and files', 'Liens et fichiers'),
				a.content ? a.content.links.length + a.content.attachments.length : 0
			],
			['indicateurs', L('Indicators', 'Indicateurs'), 0]
		];
	});
	const item = (active: boolean) => [
		'flex items-center px-4 py-2 whitespace-nowrap',
		active
			? 'bg-side-on font-semibold text-side-on-ink'
			: 'text-side-muted hover:bg-side-line hover:text-side-ink'
	];
	async function openView(id: string) {
		session.show(id);
		if (!home) await goto('/');
		window.scrollTo({ top: 0 });
	}

	onMount(() => {
		try {
			theme = localStorage.getItem('cachet.theme') ?? 'systeme';
		} catch {
			/* stockage refusé : thème du système */
		}
		i18n.restore();
		session.restore();
		void status().then((s) => (session.app = s?.version ?? null));
	});

	const THEMES = $derived([
		['systeme', L('System', 'Système')],
		['clair', L('Light', 'Clair')],
		['sombre', L('Dark', 'Sombre')],
		['sepia', L('Sepia', 'Sépia')],
		['contraste', L('High contrast', 'Contraste élevé')]
	] as const);
	/** `applyTheme` vient de static/theme.js, chargé avant le rendu : une seule règle. */
	function chooseTheme() {
		try {
			if (theme === 'systeme') localStorage.removeItem('cachet.theme');
			else localStorage.setItem('cachet.theme', theme);
		} catch {
			/* stockage refusé : le thème vaut pour cette page */
		}
		window.applyTheme(theme);
	}
	async function stop() {
		if (await quit()) {
			session.app = null;
			stopped = true;
		}
	}
</script>

<a href="#contenu" class="fixed top-2 left-2 z-50 btn -translate-y-20 btn-main focus:translate-y-0">
	{L('Skip to content', 'Aller au contenu')}
</a>
<div class="lg:flex">
	<header
		class="no-print side lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-side-line"
	>
		<a
			href="/"
			class="float-left flex items-center gap-3 px-4 py-3 font-display text-2xl font-semibold lg:py-6 lg:text-3xl"
		>
			<Mark /> Cachet
		</a>
		<nav
			aria-label={L('Main', 'Principale')}
			class="clear-both flex flex-wrap max-lg:border-t max-lg:border-side-line lg:flex-1 lg:flex-col lg:flex-nowrap"
		>
			<ul class="flex max-w-full overflow-x-auto lg:flex-col lg:overflow-visible">
				<li>
					<a
						href="/"
						class={item(home && !session.analysis)}
						aria-current={home && !session.analysis ? 'page' : undefined}
						onclick={() => session.close()}
					>
						{session.analysis ? L('New message', 'Nouveau message') : L('Analyse', 'Analyser')}
					</a>
				</li>
				{#each views as [id, label, n] (id)}
					{const active = $derived(home && session.view === id)}
					<li>
						<button
							class={[item(active), 'w-full text-left']}
							aria-current={active ? 'true' : undefined}
							onclick={() => openView(id)}
						>
							{label}{#if n}<span class="ml-auto pl-2 text-sm font-normal">
									{n}
								</span>{/if}
						</button>
					</li>
				{/each}
			</ul>
			<ul
				class="flex max-w-full overflow-x-auto lg:mt-3 lg:flex-col lg:overflow-visible lg:border-t lg:border-side-line lg:pt-3"
			>
				{#each links as [href, label] (href)}
					{const active = $derived(page.url.pathname === href)}
					<li>
						<a {href} aria-current={active ? 'page' : undefined} class={item(active)}>{label}</a>
					</li>
				{/each}
			</ul>
		</nav>
		<div
			class="absolute top-2 right-3 flex items-center gap-2 lg:static lg:border-t lg:border-side-line lg:px-4 lg:py-3"
		>
			<select
				bind:value={theme}
				onchange={chooseTheme}
				aria-label={L('Theme', 'Thème')}
				class="min-w-0 rounded-sm bg-side py-1 text-sm lg:flex-1"
			>
				{#each THEMES as [id, label] (id)}<option value={id}>{label}</option>{/each}
			</select>
			<select
				value={i18n.locale}
				onchange={(e) => i18n.set(e.currentTarget.value as Locale)}
				aria-label={L('Language', 'Langue')}
				class="rounded-sm bg-side py-1 text-sm"
			>
				<option value="en" lang="en">EN</option><option value="fr" lang="fr"> FR </option>
			</select>
			{#if session.app}
				<button
					class="quiet px-1 text-side-muted hover:text-side-ink"
					onclick={stop}
					aria-label={L('Quit the application', "Quitter l'application")}
					title={L('Quit the application', "Quitter l'application")}
				>
					<Power size={17} />
				</button>
			{/if}
		</div>
	</header>
	<div class="min-w-0 flex-1">
		{#if stopped}
			<p role="status" class="no-print bg-low px-4 py-2 text-center text-sm">
				{L(
					'The application is stopped. Analysis still works on this page; DNS checks require restarting Cachet.',
					"L'application est arrêtée. L'analyse reste possible sur cette page ; les contrôles DNS demandent de relancer Cachet."
				)}
			</p>
		{/if}
		<main id="contenu" class="mx-auto max-w-[100rem] px-4 py-6 lg:px-8">
			{@render children()}
		</main>
	</div>
</div>
