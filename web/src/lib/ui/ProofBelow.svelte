<script lang="ts">
	import Proof from './Proof.svelte';
	import { useTab } from './workspace.svelte.ts';
	/** Preuve ouverte sous son élément, sur toute la largeur : rien d'autre ne se déplace de côté. */
	let { id, role }: { id: string; role?: 'cell' } = $props();
	const tab = useTab();
</script>

{#if tab.proof?.key === id && tab.proof.rows.length && !tab.side}
	<div
		{role}
		class="no-print col-span-full mt-2 cursor-auto border-l-4 border-accent bg-raised px-3 py-2.5"
	>
		<Proof />
	</div>
{/if}
