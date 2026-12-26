<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import Lines from './Lines.svelte';
	import { useTab } from './workspace.svelte.ts';

	/** En-têtes d'où vient l'élément cliqué, passage surligné. */
	const tab = useTab();
	const rows = $derived(
		(tab.proof?.rows ?? []).flatMap((i) => tab.analysis?.message.headers[i] ?? [])
	);
</script>

{#each rows as h, i (h.index)}
	<div data-row={h.index} class={i ? 'mt-3 border-t border-line pt-3' : ''}>
		<p class="flex flex-wrap items-baseline justify-between gap-x-4">
			<strong class="min-w-0 break-words text-name">{h.name}</strong>
			<button class="text-sm link" onclick={() => tab.reveal(h.index)}>
				{L('See in the headers', 'Voir dans les en-têtes')}
			</button>
		</p>
		<div class="mt-1 code text-[0.8rem] leading-relaxed">
			<Lines {h} mark={tab.proof?.mark} />
		</div>
	</div>
{/each}
