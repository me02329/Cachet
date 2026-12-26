<script lang="ts">
	import { L, read, type Text } from '#lib/i18n.svelte.ts';
	import { analyze } from '#lib/core/analyze.ts';
	import { compare } from '#lib/core/extract.ts';
	import Loader from '#lib/ui/Loader.svelte';
	import { session } from '#lib/ui/session.svelte.ts';

	interface Side {
		input: string | Uint8Array;
		label: Text;
	}
	const current = session.input === null ? null : { input: session.input, label: session.label };
	let left = $state.raw<Side | null>(null);
	let right = $state.raw<Side | null>(current);
	let onlyDiff = $state(true);
	const rows = $derived(left && right ? compare(analyze(left.input), analyze(right.input)) : []);
	const gaps = $derived(rows.filter((r) => !r.same).length);
	const shown = $derived(rows.filter((r) => !onlyDiff || !r.same));
</script>

<svelte:head><title>{L('Compare · Cachet', 'Comparer · Cachet')}</title></svelte:head>
<h1 class="text-2xl font-semibold">{L('Compare two messages', 'Comparer deux messages')}</h1>
<p class="mt-1 mb-5 max-w-2xl text-muted">
	{L(
		'A genuine message from the same sender next to the doubtful one: the differences stand out.',
		'Un message authentique du même expéditeur, face à celui qui paraît douteux : les écarts sautent aux yeux.'
	)}
</p>

{#snippet side(value: Side | null, title: string, set: (s: Side | null) => void)}
	{#if value}
		<div class="flex flex-wrap items-center gap-2 border-y border-line py-3">
			<p class="mr-auto min-w-0 break-words">
				<span class="block text-sm text-muted">{title}</span><strong>{read(value.label)}</strong>
			</p>
			<button class="btn" onclick={() => set(null)}>{L('Change', 'Changer')}</button>
		</div>
	{:else}
		<Loader compact label={title} onload={(input, label) => set({ input, label })} />
	{/if}
{/snippet}

<div class="grid items-start gap-4 lg:grid-cols-2">
	{@render side(left, L('Reference message', 'Message de référence'), (s) => (left = s))}
	{@render side(right, L('Message to examine', 'Message à examiner'), (s) => (right = s))}
</div>

{#if left && right}
	<section class="mt-10">
		<div class="mb-3 flex flex-wrap items-center gap-3">
			<h2 class="mr-auto text-lg font-semibold">
				{L(
					`${gaps} difference${gaps > 1 ? 's' : ''} out of ${rows.length} points`,
					`${gaps} différence${gaps > 1 ? 's' : ''} sur ${rows.length} points`
				)}
			</h2>
			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" bind:checked={onlyDiff} class="size-4 accent-link" />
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
							{L('Reference', 'Référence')}
						</th><th class="py-2">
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
{/if}
