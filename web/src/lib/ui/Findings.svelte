<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { severityLabel, type Finding } from '#lib/core/rules.ts';
	import { ChevronDown } from '@lucide/svelte';
	import { SEVERITY_DOT, SEVERITY_INK } from './labels';
	import ProofBelow from './ProofBelow.svelte';
	import Source from './Source.svelte';
	import { proofOf, split, useTab } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	const tab = useTab();
	const parts = $derived(split(a));
</script>

{#snippet finding(f: Finding, i: number)}
	{const proof = $derived(proofOf(a, i))}
	<li
		class={[
			'grid gap-x-5 border-b border-line px-3 py-3 @2xl:grid-cols-[5.5rem_minmax(0,1fr)]',
			proof.rows.length && 'cursor-pointer hover:bg-stripe'
		]}
		data-item="f{i}"
		data-on={tab.on(`f${i}`)}
	>
		<p class={['flex items-baseline gap-2 text-sm font-semibold', SEVERITY_INK[f.severity]]}>
			<span class={['size-2.5 shrink-0 rounded-full', SEVERITY_DOT[f.severity]]}></span>
			{severityLabel(f.severity)}
		</p>
		<div class="min-w-0">
			<h3 class="font-semibold break-words">{f.title}</h3>
			<p class="max-w-[68ch] break-words">{f.why}</p>
			{#if f.legit}<p class="mt-0.5 max-w-[68ch] text-sm text-muted">
					{L('Possible harmless explanation:', 'Explication anodine possible :')}
					{f.legit}
				</p>{/if}
			{#each f.evidence.filter((e) => e.header === null) as e, j (j)}
				<p class="mt-1 code text-muted">{e.text}</p>
			{/each}
			<div class="mt-1"><Source {proof} /></div>
			<ProofBelow id="f{i}" />
		</div>
	</li>
{/snippet}

<h2 class="title">{parts.main.length ? L('Why', 'Pourquoi') : L('Findings', 'Constats')}</h2>
{#if parts.main.length}
	<ul class="border-t border-line">
		{#each parts.main as [f, i] (i)}{@render finding(f, i)}{/each}
	</ul>
{:else}
	<p class="mb-3">
		{a.findings.length
			? L('Nothing serious in the headers.', 'Aucun écart sérieux dans les en-têtes.')
			: L('No rule was triggered.', "Aucune règle ne s'est déclenchée.")}
	</p>
{/if}
{#if parts.rest.length}
	<button
		class="flex w-full items-center gap-2 border-b border-line px-3 py-3 text-left font-medium text-link hover:bg-stripe"
		aria-expanded={tab.all}
		onclick={() => (tab.all = !tab.all)}
	>
		<ChevronDown size={18} class={tab.all ? 'rotate-180' : ''} />
		<span>
			{tab.all
				? L('Hide the other findings', 'Masquer les autres constats')
				: L(
						`Show ${parts.rest.length} more finding${parts.rest.length > 1 ? 's' : ''}`,
						`Afficher ${parts.rest.length} autre${parts.rest.length > 1 ? 's constats' : ' constat'}`
					)}
			<span class="text-sm font-normal text-muted">({parts.counts})</span>
		</span>
	</button>
	<ul class={tab.all ? '' : 'hidden print:block'}>
		{#each parts.rest as [f, i] (i)}{@render finding(f, i)}{/each}
	</ul>
{/if}
