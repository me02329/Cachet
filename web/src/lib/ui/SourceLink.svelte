<script lang="ts">
	import { session } from './session.svelte.ts';

	/** Champ d'où vient une information. Survol et focus tirent le fil (voir Linked). */
	let { index, label }: { index: number; label?: string } = $props();
	const name = $derived(label ?? session.analysis?.message.headers[index]?.name ?? '');
</script>

<button
	class="link"
	onclick={() => {
		// Sans la colonne des en-têtes (petit écran), on va au champ lui-même.
		if (!matchMedia('(min-width: 80rem)').matches) void session.reveal(index);
	}}
>
	{name}
</button>
