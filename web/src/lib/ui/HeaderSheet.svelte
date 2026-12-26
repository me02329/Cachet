<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { readingOrder } from '#lib/core/format.ts';
	import type { Header } from '#lib/core/headers.ts';
	import { authorLabel, explain } from '#lib/core/lexicon.ts';
	import type { Finding } from '#lib/core/rules.ts';
	import Copy from './Copy.svelte';
	import { SEVERITY_INK } from './labels';
	import Lines from './Lines.svelte';
	import { useTab, workspace } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	const tab = useTab();

	const MODES = $derived([
		['grouped', L('Grouped', 'Regroupés')],
		['original', L('Original order', "Ordre d'origine")],
		['raw', L('Raw text', 'Texte brut')]
	] as const);
	const groupTitle = (g: string) =>
		({
			Authentication: L('Authentication', 'Authentification'),
			Route: L('Route', 'Trajet'),
			'Other fields': L('Other fields', 'Autres champs'),
			'Technical fields': L('Technical fields', 'Champs techniques')
		})[g] ?? g;
	const sequence = $derived(tab.mode === 'original');
	const rawText = $derived(a.message.headers.map((h) => h.raw).join('\n'));
	/** Notes de marge : chaque constat est rappelé sur le premier champ qui le prouve. */
	const notes = $derived.by(() => {
		const map: Record<number, { f: Finding; i: number }[]> = {};
		for (const [i, f] of a.findings.entries()) {
			const at = f.evidence.find((e) => e.header !== null)?.header;
			if (at !== undefined && at !== null) (map[at] ??= []).push({ f, i });
		}
		return map;
	});
	const match = (h: Header) => {
		const q = tab.query.trim().toLowerCase();
		return !q || h.key.includes(q) || h.decoded.toLowerCase().includes(q);
	};
	const groups = $derived(
		(tab.mode === 'original'
			? [{ group: '', headers: a.message.headers }]
			: readingOrder(a.message.headers, (h) => !!notes[h.index])
		)
			.map((g) => ({ ...g, headers: g.headers.filter(match) }))
			.filter((g) => g.headers.length)
	);
	const count = $derived(groups.reduce((n, g) => n + g.headers.length, 0));
</script>

<div class="no-print mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
	<div class="flex" role="radiogroup" aria-label={L('Layout', 'Présentation')}>
		{#each MODES as [id, label] (id)}
			<label
				class={[
					'cursor-pointer border-y border-r border-field px-3 py-1.5 text-sm first:rounded-l-sm first:border-l last:rounded-r-sm has-focus-visible:outline-2 has-focus-visible:outline-link',
					tab.mode === id ? 'bg-accent-soft font-semibold' : 'bg-raised hover:bg-sunken'
				]}
			>
				<input
					type="radio"
					class="sr-only"
					name="layout-{tab.id}"
					value={id}
					bind:group={tab.mode}
				/>{label}
			</label>
		{/each}
	</div>
	{#if tab.mode !== 'raw'}
		<input
			bind:value={tab.query}
			type="search"
			aria-label={L('Filter the fields', 'Filtrer les champs')}
			placeholder={L('Filter', 'Filtrer')}
			class="input max-w-52"
		/>
	{/if}
	<span class="ml-auto">
		<Copy text={() => rawText} label={L('Copy the headers', 'Copier les en-têtes')} />
	</span>
</div>

{#if a.message.notes.length}
	<p class="mb-4 text-sm text-muted">
		{L('Text adapted:', 'Texte adapté :')}
		{a.message.notes.join(' ')}
	</p>
{/if}

{#if tab.mode === 'raw'}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<pre tabindex="0" class="overflow-x-auto code leading-relaxed whitespace-pre-wrap">{rawText}</pre>
{:else}
	{#each groups as g (g.group)}
		<section class="mb-9">
			{const folds = $derived(g.group === 'Technical fields' && !tab.query)}
			{#if folds}
				<h2 class="border-b border-field pb-1">
					<button
						class="title mb-0 flex w-full items-baseline gap-2 text-left"
						aria-expanded={tab.technical}
						onclick={() => (tab.technical = !tab.technical)}
					>
						{groupTitle(g.group)}
						<span class="text-sm font-normal text-muted">
							{g.headers.length}, {tab.technical ? L('hide', 'masquer') : L('show', 'afficher')}
						</span>
					</button>
				</h2>
			{:else if g.group}<h2 class="title border-b border-field pb-1">{groupTitle(g.group)}</h2>{/if}
			<dl hidden={folds && !tab.technical}>
				{#each g.headers as h (h.index)}
					{const entry = $derived(explain(h.name))}
					{const list = $derived(notes[h.index] ?? [])}
					{const limit = $derived(sequence && h.index === a.auth.boundary)}
					<div
						data-field={h.index}
						class={[
							'grid gap-x-6 border-b border-line py-2.5 @2xl:grid-cols-[13rem_minmax(0,1fr)] @5xl:grid-cols-[13rem_minmax(0,1fr)_17rem]',
							limit && 'border-t-2 border-t-mid-ink',
							tab.field === h.index && 'bg-low'
						]}
					>
						<dt class="min-w-0">
							<span class="font-semibold break-words text-name">{h.name}</span>
							<button
								class="no-print ml-1 inline-grid size-5 place-items-center rounded-full border border-field align-middle text-xs font-semibold text-muted not-aria-expanded:hover:border-accent not-aria-expanded:hover:bg-accent-soft not-aria-expanded:hover:text-ink aria-expanded:border-accent aria-expanded:bg-accent aria-expanded:text-accent-contrast"
								aria-expanded={!!tab.explained[h.index]}
								aria-label={L(`Explain ${h.name}`, `Expliquer ${h.name}`)}
								title={L('Explain this field', 'Expliquer ce champ')}
								onclick={() => (tab.explained[h.index] = !tab.explained[h.index])}
							>
								?
							</button>
						</dt>
						<dd
							class={[
								'min-w-0',
								h.key === 'subject' ? 'font-semibold break-words' : 'code leading-relaxed'
							]}
						>
							<Lines {h} />
						</dd>
						{#if list.length || limit}
							<dd class="mt-1 text-sm @2xl:col-start-2 @5xl:col-start-3 @5xl:row-start-1 @5xl:mt-0">
								{#if limit}<p>
										<strong>{L('Trust boundary.', 'Limite de confiance.')}</strong>
										{L(
											'From here on, everything is supplied by the sender, who may have made it up.',
											"À partir d'ici, tout est fourni par l'émetteur, qui a pu l'inventer."
										)}
									</p>{/if}
								{#each list as { f, i } (i)}<p class="flex gap-1.5">
										<span
											aria-hidden="true"
											class={['text-xs leading-5', SEVERITY_INK[f.severity]]}
										>
											▲
										</span><button
											class="text-left decoration-muted underline-offset-4 hover:underline"
											title={L('See the finding', 'Voir le constat')}
											onclick={() => tab.explain(i)}
										>
											{f.title}
										</button>
									</p>{/each}
							</dd>
						{/if}
						{#if tab.explained[h.index]}
							<dd class="mt-2 max-w-3xl bg-sunken px-4 py-3 @2xl:col-start-2">
								<p>{entry.text}</p>
								{#if entry.check}<p class="mt-2">
										<strong>{L('To check.', 'À vérifier.')}</strong>
										{entry.check}
									</p>{/if}
								<p class="mt-2 flex flex-wrap items-center gap-x-4 text-sm text-muted">
									{#if entry.by}<span>
											{L('Written by:', 'Écrit par :')}
											{authorLabel(entry.by)}
										</span>{/if}
									{#if entry.ref}<span>{entry.ref}</span>{/if}
									{#if entry.id}<button
											class="link"
											onclick={() => workspace.openTool('glossary', entry.id, true)}
										>
											{L('Open in the glossary', 'Ouvrir dans le lexique')}
										</button>{/if}
									<Copy text={h.raw} label={L('Copy this field', 'Copier ce champ')} />
								</p>
							</dd>
						{/if}
					</div>
				{/each}
			</dl>
		</section>
	{:else}<p class="text-muted">
			{L(`No field matches “${tab.query}”.`, `Aucun champ ne correspond à « ${tab.query} ».`)}
		</p>{/each}
	{#if tab.query && count}<p class="text-sm text-muted" role="status">
			{L(
				`${count} field${count > 1 ? 's' : ''} out of ${a.message.headers.length}`,
				`${count} champ${count > 1 ? 's' : ''} sur ${a.message.headers.length}`
			)}
		</p>{/if}
{/if}
