<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { defang, extractIocs, iocLabel, toCsv } from '#lib/core/extract.ts';
	import { Download } from '@lucide/svelte';
	import Copy from './Copy.svelte';
	import ProofBelow from './ProofBelow.svelte';
	import Source from './Source.svelte';
	import { useTab } from './workspace.svelte.ts';
	import { download } from './files';
	import Menu from './Menu.svelte';

	let { a }: { a: Analysis } = $props();
	const tab = useTab();
	const iocs = $derived(extractIocs(a));
	const show = (v: string) => (tab.defang ? defang(v) : v);
	/** Le fichier suit la case « Neutraliser », comme l'affichage. */
	function save(format: 'csv' | 'json' | 'txt') {
		const list = iocs.map((i) => ({ ...i, value: show(i.value) }));
		const [type, content] = {
			csv: ['text/csv', '\uFEFF' + toCsv(list)],
			json: [
				'application/json',
				JSON.stringify(
					list.map(({ type, value, source, declared }) => ({ type, value, source, declared })),
					null,
					2
				)
			],
			txt: ['text/plain', list.map((i) => i.value).join('\n') + '\n']
		}[format] as [string, string];
		download(`${L('indicators', 'indicateurs')}.${format}`, type, content);
	}
</script>

<div class="no-print mb-3 flex flex-wrap items-center gap-2">
	<label class="mr-auto flex items-center gap-2 text-sm">
		<input type="checkbox" bind:checked={tab.defang} class="size-4 accent-link" />
		{L('Defang (example[.]com)', 'Neutraliser (exemple[.]fr)')}
	</label>
	<Copy
		text={() => iocs.map((i) => show(i.value)).join('\n')}
		label={L('Copy the list', 'Copier la liste')}
	/>
	<Menu label={L('Export the indicators', 'Exporter les indicateurs')} class="btn">
		{#snippet face()}<Download size={16} /> {L('Export', 'Exporter')}{/snippet}
		<li><button onclick={() => save('csv')}>CSV</button></li>
		<li><button onclick={() => save('json')}>JSON</button></li>
		<li>
			<button onclick={() => save('txt')}>{L('Text, one per line', 'Texte, un par ligne')}</button>
		</li>
	</Menu>
</div>
<ul class="divide-y divide-line border-y border-line text-sm">
	{#each iocs as i, n (i.type + i.value)}
		<li
			class={[
				'grid grid-cols-[minmax(0,1fr)_2rem] items-start gap-x-4 px-3 py-2 @3xl:grid-cols-[5.5rem_minmax(0,1fr)_14rem_2rem]',
				i.header !== null && 'cursor-pointer hover:bg-stripe'
			]}
			data-item="ioc{n}"
			data-on={tab.on(`ioc${n}`)}
		>
			<span class="col-start-1 text-muted">{iocLabel(i.type)}</span>
			<span class="col-start-1 code break-all @3xl:col-start-2">{show(i.value)}</span>
			<div class="col-start-1 text-muted @3xl:col-start-3">
				{#if i.header !== null}<Source
						proof={{ key: `ioc${n}`, rows: [i.header], mark: i.value }}
						label={i.source}
					/>{:else}{i.source},{/if}
				{i.declared ? L('claimed', 'déclaré') : L('observed', 'constaté')}
			</div>
			<span class="no-print col-start-2 row-start-1 @3xl:col-start-4">
				<Copy text={show(i.value)} label={L(`Copy ${i.value}`, `Copier ${i.value}`)} bare />
			</span>
			<ProofBelow id="ioc{n}" />
		</li>
	{:else}
		<li class="p-3 text-muted">{L('No external indicator.', 'Aucun indicateur externe.')}</li>
	{/each}
</ul>
