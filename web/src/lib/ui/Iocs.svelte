<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { defang, extractIocs, iocLabel, toCsv } from '#lib/core/extract.ts';
	import { Download } from '@lucide/svelte';
	import Copy from './Copy.svelte';
	import SourceLink from './SourceLink.svelte';
	import { download } from './files';

	let { a }: { a: Analysis } = $props();
	let safe = $state(true);
	const iocs = $derived(extractIocs(a));
	const show = (v: string) => (safe ? defang(v) : v);
</script>

<div class="no-print mb-3 flex flex-wrap items-center gap-2">
	<label class="mr-auto flex items-center gap-2 text-sm">
		<input type="checkbox" bind:checked={safe} class="size-4 accent-link" />
		{L('Defang (example[.]com)', 'Neutraliser (exemple[.]fr)')}
	</label>
	<Copy
		text={() => iocs.map((i) => show(i.value)).join('\n')}
		label={L('Copy the list', 'Copier la liste')}
	/>
	<button
		class="btn"
		onclick={() =>
			download(
				L('indicators.csv', 'indicateurs.csv'),
				'text/csv',
				'\uFEFF' + toCsv(iocs.map((i) => ({ ...i, value: show(i.value) })))
			)}
	>
		<Download size={16} /> CSV
	</button>
</div>
<ul class="divide-y divide-line border-y border-line text-sm">
	{#each iocs as i (i.type + i.value)}
		<li
			class="grid items-center gap-x-4 px-3 py-1.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_13rem_2rem]"
			data-src={i.header ?? undefined}
			data-mark={i.value}
		>
			<span class="text-muted">{iocLabel(i.type)}</span>
			<span class="code break-all">{show(i.value)}</span>
			<span class="text-xs text-muted">
				{#if i.header !== null}<SourceLink
						index={i.header}
						label={i.source}
					/>{:else}{i.source}{/if}, {i.declared
					? L('claimed', 'déclaré')
					: L('observed', 'constaté')}
			</span>
			<span class="no-print">
				<Copy text={show(i.value)} label={L(`Copy ${i.value}`, `Copier ${i.value}`)} bare />
			</span>
		</li>
	{:else}
		<li class="p-3 text-muted">{L('No external indicator.', 'Aucun indicateur externe.')}</li>
	{/each}
</ul>
