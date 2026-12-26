<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { readingOrder } from '#lib/core/format.ts';
	import type { Header } from '#lib/core/headers.ts';
	import { authorLabel, explain } from '#lib/core/lexicon.ts';
	import type { Finding } from '#lib/core/rules.ts';
	import { Info } from '@lucide/svelte';
	import Copy from './Copy.svelte';
	import { SEVERITY_INK } from './labels';
	import Lines from './Lines.svelte';
	import { session } from './session.svelte';

	let { a }: { a: Analysis } = $props();
	let mode = $state<'grouped' | 'original' | 'raw'>('grouped');
	let query = $state('');
	let technical = $state(false);
	let open = $state<Record<number, boolean>>({});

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
	const sequence = $derived(mode === 'original');
	const rawText = $derived(a.message.headers.map((h) => h.raw).join('\n'));
	/** Notes de marge : chaque constat est rappelé sur le premier champ qui le prouve. */
	const notes = $derived.by(() => {
		const map: Record<number, Finding[]> = {};
		for (const f of a.findings) {
			const at = f.evidence.find((e) => e.header !== null)?.header;
			if (at !== undefined && at !== null) (map[at] ??= []).push(f);
		}
		return map;
	});
	const match = (h: Header) => {
		const q = query.trim().toLowerCase();
		return !q || h.key.includes(q) || h.decoded.toLowerCase().includes(q);
	};
	const groups = $derived(
		(mode === 'original'
			? [{ group: '', headers: a.message.headers }]
			: readingOrder(a.message.headers, (h) => !!notes[h.index])
		)
			.map((g) => ({ ...g, headers: g.headers.filter(match) }))
			.filter((g) => g.headers.length)
	);
	const count = $derived(groups.reduce((n, g) => n + g.headers.length, 0));

	$effect(() => {
		const i = session.focus;
		if (i === null) return;
		query = '';
		mode = 'grouped';
		technical = true;
		requestAnimationFrame(() => {
			const row = document.getElementById(`champ-${i}`);
			row?.scrollIntoView({ block: 'center' });
			row?.querySelector('button')?.focus({ preventScroll: true });
		});
	});
</script>

<div class="no-print mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
	<div class="flex" role="radiogroup" aria-label={L('Layout', 'Présentation')}>
		{#each MODES as [id, label] (id)}
			<label
				class={[
					'cursor-pointer border-y border-r border-field px-3 py-1.5 text-sm first:rounded-l-sm first:border-l last:rounded-r-sm has-focus-visible:outline-2 has-focus-visible:outline-link',
					mode === id ? 'bg-accent-soft font-semibold' : 'bg-raised hover:bg-sunken'
				]}
			>
				<input
					type="radio"
					class="sr-only"
					name="presentation"
					value={id}
					bind:group={mode}
				/>{label}
			</label>
		{/each}
	</div>
	{#if mode !== 'raw'}
		<input
			bind:value={query}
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

{#if mode === 'raw'}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<pre tabindex="0" class="overflow-x-auto code leading-relaxed whitespace-pre-wrap">{rawText}</pre>
{:else}
	{#each groups as g (g.group)}
		<section class="mb-9">
			{const folds = $derived(g.group === 'Technical fields' && !query)}
			{#if folds}
				<h2 class="border-b border-field pb-1">
					<button
						class="title mb-0 flex w-full items-baseline gap-2 text-left"
						aria-expanded={technical}
						onclick={() => (technical = !technical)}
					>
						{groupTitle(g.group)}
						<span class="text-sm font-normal text-muted">
							{g.headers.length}, {technical ? L('hide', 'masquer') : L('show', 'afficher')}
						</span>
					</button>
				</h2>
			{:else if g.group}<h2 class="title border-b border-field pb-1">{groupTitle(g.group)}</h2>{/if}
			<dl hidden={folds && !technical}>
				{#each g.headers as h (h.index)}
					{const entry = $derived(explain(h.name))}
					{const list = $derived(notes[h.index] ?? [])}
					{const limit = $derived(sequence && h.index === a.auth.boundary)}
					<div
						id="champ-{h.index}"
						class={[
							'group grid gap-x-6 border-b border-line py-2.5 md:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_17rem]',
							limit && 'border-t-2 border-t-mid-ink',
							session.focus === h.index && 'bg-low'
						]}
					>
						<dt class="relative min-w-0 max-md:pr-6">
							<span class="font-semibold break-words text-name">{h.name}</span>
							<!-- Discret : visible au survol de la ligne, au clavier, et toujours au toucher. -->
							<button
								class="no-print absolute top-1 right-0 text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100 aria-expanded:opacity-100 md:-right-5 pointer-coarse:opacity-100"
								aria-expanded={!!open[h.index]}
								aria-label={L(`Explain ${h.name}`, `Expliquer ${h.name}`)}
								title={L('Explain this field', 'Expliquer ce champ')}
								onclick={() => (open[h.index] = !open[h.index])}
							>
								<Info size={16} />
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
							<dd class="mt-1 text-sm md:col-start-2 xl:col-start-3 xl:row-start-1 xl:mt-0">
								{#if limit}<p>
										<strong>{L('Trust boundary.', 'Limite de confiance.')}</strong>
										{L(
											'From here on, everything is supplied by the sender, who may have made it up.',
											"À partir d'ici, tout est fourni par l'émetteur, qui a pu l'inventer."
										)}
									</p>{/if}
								{#each list as f, i (i)}<p class="flex gap-1.5">
										<span
											aria-hidden="true"
											class={['text-xs leading-5', SEVERITY_INK[f.severity]]}
										>
											▲
										</span><button
											class="text-left decoration-muted underline-offset-4 hover:underline"
											title={L('See the finding', 'Voir le constat')}
											onclick={() => session.show('constats', f.id)}
										>
											{f.title}
										</button>
									</p>{/each}
							</dd>
						{/if}
						{#if open[h.index]}
							<dd class="mt-2 max-w-3xl bg-sunken px-4 py-3 md:col-start-2">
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
									{#if entry.id}<a class="link" href="#/glossary#{entry.id}">
											{L('Glossary', 'Lexique')}
										</a>{/if}
									<Copy text={h.raw} label={L('Copy this field', 'Copier ce champ')} />
								</p>
							</dd>
						{/if}
					</div>
				{/each}
			</dl>
		</section>
	{:else}<p class="text-muted">
			{L(`No field matches “${query}”.`, `Aucun champ ne correspond à « ${query} ».`)}
		</p>{/each}
	{#if query && count}<p class="text-sm text-muted" role="status">
			{L(
				`${count} field${count > 1 ? 's' : ''} out of ${a.message.headers.length}`,
				`${count} champ${count > 1 ? 's' : ''} sur ${a.message.headers.length}`
			)}
		</p>{/if}
{/if}
