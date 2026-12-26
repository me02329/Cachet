<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { tick } from 'svelte';
	import { useTab, type Proof } from './workspace.svelte.ts';

	/** Bouton qui montre la preuve d'un élément `data-item` : voir Linked et ProofBelow. */
	let { proof, label }: { proof: Proof; label?: string } = $props();
	const tab = useTab();
	const on = $derived(tab.proof?.key === proof.key);
	const names = $derived(
		label ??
			[...new Set(proof.rows.map((i) => tab.analysis?.message.headers[i]?.name ?? ''))].join(', ')
	);

	/** Ouvrir une preuve resserre la page : l'élément cliqué reste sous le pointeur. */
	async function toggle(e: MouseEvent) {
		const item = (e.currentTarget as Element).closest('[data-item]');
		const scroller = item?.closest('[data-scroller]');
		const before = item?.getBoundingClientRect().top ?? 0;
		tab.toggle(proof);
		await tick();
		if (item && scroller) scroller.scrollTop += item.getBoundingClientRect().top - before;
	}
</script>

{#if proof.rows.length}
	<div class="no-print min-w-0 text-sm">
		<button
			data-source
			class="text-left break-words link"
			aria-expanded={on}
			title={on
				? L('Hide the proof', 'Masquer la preuve')
				: L('Show the proof', 'Montrer la preuve')}
			onclick={toggle}
		>
			{names}
		</button>
	</div>
{/if}
