<script lang="ts">
	/** Repère d'un message comparé : A pour la référence, B pour celui qu'on examine. */
	let { side }: { side: 'left' | 'right' } = $props();
</script>

<span
	data-letter
	class={[
		'inline-grid size-5 shrink-0 place-items-center rounded-full align-middle font-sans text-xs leading-none font-bold',
		side === 'left' ? 'bg-ink text-page' : 'bg-accent text-accent-contrast'
	]}
>
	{side === 'left' ? 'A' : 'B'}
</span>
