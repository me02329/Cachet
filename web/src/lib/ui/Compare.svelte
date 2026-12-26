<script lang="ts">
	import { L, read } from '#lib/i18n.svelte.ts';
	import { diffHeaders, type Part } from '#lib/core/diff.ts';
	import { compare } from '#lib/core/extract.ts';
	import { ArrowLeftRight } from '@lucide/svelte';
	import Letter from '#lib/ui/Letter.svelte';
	import Loader from '#lib/ui/Loader.svelte';
	import { useTab, workspace, type Source } from '#lib/ui/workspace.svelte.ts';

	const tab = useTab();
	const rows = $derived(
		tab.pair.left && tab.pair.right ? compare(tab.pair.left, tab.pair.right) : []
	);
	const fields = $derived(
		tab.pair.left && tab.pair.right
			? diffHeaders(tab.pair.left.message.headers, tab.pair.right.message.headers)
			: []
	);
	const uneven = $derived(fields.filter((f) => !f.same));
	const COLUMNS = '@4xl:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1fr)]';
	/** Messages déjà ouverts : on les prend d'un clic. */
	const open = $derived(
		workspace.messages.filter(
			(t, i, all) => all.findIndex((x) => x.source?.input === t.source?.input) === i
		)
	);
	const gaps = $derived(rows.filter((r) => !r.same).length);
	const shown = $derived(rows.filter((r) => !tab.onlyDiff || !r.same));
</script>

<h1 class="text-4xl">{L('Compare two messages', 'Comparer deux messages')}</h1>
<p class="mt-3 mb-6 max-w-2xl text-muted">
	{L(
		'A genuine message from the same sender next to the doubtful one: the differences stand out.',
		'Un message authentique du même expéditeur, face à celui qui paraît douteux : les écarts sautent aux yeux.'
	)}
</p>

{#snippet side(at: 'left' | 'right', title: string)}
	{const value = $derived<Source | null>(tab[at])}
	{#if value}
		<div class="flex flex-wrap items-center gap-2 border-y border-line py-3">
			<p class="mr-auto min-w-0 break-words">
				<span class="flex items-center gap-2 text-sm text-muted"><Letter side={at} />{title}</span>
				<strong>{tab.named(at)}</strong>
				<span class="block text-sm text-muted">
					{tab.pair[at]?.from[0]?.address ?? read(value.label)}
				</span>
			</p>
			<button class="btn" onclick={() => (tab[at] = null)}>{L('Change', 'Changer')}</button>
		</div>
	{:else}
		<div>
			<Loader
				compact
				label={title}
				bind:text={tab.drafts[at]}
				onload={([first]) => (tab[at] = first ?? null)}
			/>
			{#if open.length}
				<p class="mt-3 text-sm text-muted">{L('Or an open message:', 'Ou un message ouvert :')}</p>
				<ul class="mt-1 grid gap-1">
					{#each open as t (t.id)}
						<li>
							<button class="text-left break-words link" onclick={() => (tab[at] = t.source)}>
								{t.title}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
{/snippet}

<div class="grid items-start gap-6 @3xl:grid-cols-2">
	{@render side('left', L('Reference message', 'Message de référence'))}
	{@render side('right', L('Message to examine', 'Message à examiner'))}
</div>

{#if tab.left && tab.right}
	<button class="mt-3 quiet" onclick={() => ([tab.left, tab.right] = [tab.right, tab.left])}>
		<ArrowLeftRight size={16} />
		{L('Swap the two messages', 'Échanger les deux messages')}
	</button>
	<!-- Reste en haut pendant le défilement : on sait toujours quel message est de quel côté. -->
	<div
		data-pair
		class="sticky top-0 z-10 -mx-4 mt-5 grid grid-cols-2 gap-x-3 border-b border-field bg-page px-4 py-2.5 @3xl:-mx-6 @3xl:px-6 @4xl:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1fr)]"
	>
		<span class="hidden self-center text-sm text-muted @4xl:block">
			{L('Compared messages', 'Messages comparés')}
		</span>
		{#each ['left', 'right'] as const as at (at)}
			<p class="flex min-w-0 items-center gap-2 @4xl:px-2" title={tab.named(at)}>
				<Letter side={at} />
				<strong class="truncate">{tab.named(at)}</strong>
			</p>
		{/each}
	</div>
	<section class="mt-6">
		<div class="mb-3 flex flex-wrap items-center gap-3">
			<h2 class="mr-auto text-2xl">
				{L(
					`${gaps} difference${gaps > 1 ? 's' : ''} out of ${rows.length} points`,
					`${gaps} différence${gaps > 1 ? 's' : ''} sur ${rows.length} points`
				)}
			</h2>
			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" bind:checked={tab.onlyDiff} class="size-4 accent-link" />
				{L('Differences only', 'Différences seulement')}
			</label>
		</div>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="overflow-x-auto"
			tabindex="0"
			role="region"
			aria-label={L('Comparison table', 'Tableau comparatif')}
		>
			<table class="w-full min-w-[36rem] table-fixed text-left text-sm">
				<thead>
					<tr class="border-b border-line">
						<th class="w-44 py-2 pr-3">Point</th><th class="py-2 pr-3">
							<Letter side="left" />
							{L('Reference', 'Référence')}
						</th><th class="py-2">
							<Letter side="right" />
							{L('To examine', 'À examiner')}
						</th>
					</tr>
				</thead>
				<tbody>
					{#each shown as r (r.label)}
						<tr class="border-b border-line align-top">
							<th scope="row" class="py-2 pr-3 font-semibold">
								{r.label}{#if !r.same}<span class="ml-2 text-sm text-mid-ink">
										{L('different', 'différent')}
									</span>{/if}
							</th>
							<td class="py-2 pr-3 code">{r.left}</td><td class="py-2 code">{r.right}</td>
						</tr>
					{:else}<tr>
							<td colspan="3" class="py-3 text-muted">
								{L('No difference.', 'Aucune différence.')}
							</td>
						</tr>{/each}
				</tbody>
			</table>
		</div>
	</section>

	{#snippet value(parts: Part[] | null, usual: boolean, at: 'left' | 'right')}
		<div class={['min-w-0 px-2 py-1.5', parts ? 'code' : 'bg-sunken text-sm text-muted']}>
			<span class="block font-sans text-xs text-muted @4xl:sr-only">
				{at === 'left' ? L('A, reference', 'A, référence') : L('B, to examine', 'B, à examiner')}
			</span>
			{#if parts}{#each parts as p, i (i)}{#if p.same}{p.text}{:else}<mark
							class={[
								'rounded-xs text-ink',
								usual
									? 'bg-sunken'
									: 'bg-mid underline decoration-mid-ink decoration-2 underline-offset-2'
							]}
						>
							{p.text}
						</mark>{/if}{/each}{:else}{L('Field missing', 'Champ absent')}{/if}
		</div>
	{/snippet}
	<section class="mt-12">
		<h2 class="text-2xl">{L('Headers face to face', 'En-têtes face à face')}</h2>
		<p class="mt-1 mb-4 max-w-[75ch] text-sm text-muted">
			{L(
				`${uneven.length} of ${fields.length} fields differ.`,
				`${uneven.length} champs sur ${fields.length} diffèrent.`
			)}
			<mark class="rounded-xs bg-mid px-1 text-ink underline decoration-mid-ink decoration-2">
				{L('Highlighted', 'Surligné')}
			</mark>
			{L('= worth a look.', '= à regarder.')}
			<mark class="rounded-xs bg-sunken px-1 text-ink">{L('Grey', 'Gris')}</mark>
			{L(
				'= changes with every message (date, identifier, route).',
				'= change à chaque message (date, identifiant, trajet).'
			)}
		</p>
		<ul class="border-t border-line">
			{#each fields as f, i (i)}
				{#if !f.same || !tab.onlyDiff}
					<li
						data-diff={f.same ? 'same' : f.usual ? 'usual' : 'different'}
						class={['grid gap-x-3 border-b border-line py-1.5', COLUMNS]}
					>
						<p class="min-w-0 py-1">
							<strong class="break-words text-name">{f.name}</strong>
							{#if !f.same}<span
									class={['block text-xs', f.usual ? 'text-muted' : 'font-semibold text-mid-ink']}
								>
									{!f.left
										? L('only in the one to examine', 'seulement à examiner')
										: !f.right
											? L('only in the reference', 'seulement en référence')
											: f.usual
												? L('usually differs', 'diffère d’habitude')
												: L('different', 'différent')}
								</span>{/if}
						</p>
						{@render value(f.left, f.usual, 'left')}
						{@render value(f.right, f.usual, 'right')}
					</li>
				{/if}
			{:else}<li class="py-3 text-muted">{L('No difference.', 'Aucune différence.')}</li>{/each}
		</ul>
	</section>
{/if}
