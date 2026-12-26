<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { authorLabel, groupLabel, GROUPS, searchLexicon } from '#lib/core/lexicon.ts';
	import { tick } from 'svelte';
	import { useTab } from './workspace.svelte.ts';

	const tab = useTab();
	let root = $state<HTMLElement>();
	const query = $derived(tab.query);
	/** Entrée demandée par l'adresse (#/glossary#reply-to) ou par un en-tête. */
	const target = $derived(tab.target);
	const go = (id: string) =>
		root?.querySelector(`[id="${id}"]`)?.scrollIntoView({ block: 'start' });
	$effect(() => {
		const id = target;
		if (!id) return;
		tab.query = '';
		void tick().then(() => go(id));
	});
	const entries = $derived(searchLexicon(query));
	const groups = $derived(
		query.trim()
			? [{ g: '' as const, list: entries }]
			: GROUPS.map((g) => ({ g, list: entries.filter((e) => e.group === g) }))
	);
	const fields = (match: string[], title: string) => match.filter((m) => m !== title.toLowerCase());
</script>

<h1 class="mb-4 text-4xl">{L('Glossary', 'Lexique')}</h1>
<input
	type="search"
	bind:value={tab.query}
	class="input max-w-md"
	aria-label={L('Search the glossary', 'Rechercher dans le lexique')}
	placeholder={L('Field name or keyword', 'Nom de champ ou mot-clé')}
/>
<p class="mt-2 text-sm text-muted" role="status">
	{L(
		`${entries.length} ${entries.length > 1 ? 'entries' : 'entry'}`,
		`${entries.length} entrée${entries.length > 1 ? 's' : ''}`
	)}
</p>
<div bind:this={root} class="mt-6 grid items-start gap-x-12 @5xl:grid-cols-[11rem_minmax(0,1fr)]">
	<nav aria-label={L('Families', 'Familles')} class="top-6 hidden @5xl:sticky @5xl:block">
		{#if !query.trim()}
			<ul>
				{#each GROUPS as g (g)}<li>
						<button
							class="block py-1 text-left text-muted hover:text-ink hover:underline"
							onclick={() => go(`group-${g}`)}
						>
							{groupLabel(g)}
						</button>
					</li>{/each}
			</ul>
		{/if}
	</nav>
	<div>
		{#each groups as { g, list } (g)}
			<section class="mb-10 scroll-mt-6" id="group-{g}">
				{#if g}<h2 class="title border-b border-field pb-1">{groupLabel(g)}</h2>{/if}
				<dl>
					{#each list as e (e.id)}
						<div
							id={e.id}
							class={[
								'grid scroll-mt-6 gap-x-8 border-b border-line py-3 @2xl:grid-cols-[14rem_minmax(0,1fr)]',
								target === e.id && 'bg-low'
							]}
						>
							<dt class="min-w-0">
								<span class="font-semibold break-words text-name">{e.title}</span>
								<span class="block text-sm text-muted">
									{#if e.by}{L('Written by:', 'Écrit par :')} {authorLabel(e.by)}{/if}
								</span>
								{#if e.ref}<span class="block text-sm text-muted">{e.ref}</span>{/if}
							</dt>
							<dd class="max-w-3xl min-w-0">
								<p>{e.text}</p>
								{#if e.check}<p class="mt-1.5">
										<strong>{L('To check.', 'À vérifier.')}</strong>
										{e.check}
									</p>{/if}
								{#if fields(e.match, e.title).length}<p class="mt-1.5 code text-muted">
										{L('Also:', 'Aussi :')}
										{fields(e.match, e.title).join(', ')}
									</p>{/if}
							</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/each}
		{#if !entries.length}<p class="text-muted">
				{L('No entry. Try a shorter word.', 'Aucune entrée. Essayer un mot plus court.')}
			</p>{/if}
	</div>
</div>
