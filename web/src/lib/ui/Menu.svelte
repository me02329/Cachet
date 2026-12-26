<script lang="ts">
	import type { Snippet } from 'svelte';
	/** Bouton qui déplie une liste d'actions. Se ferme au choix, au clic ailleurs et avec Échap. */
	let {
		label,
		title,
		face,
		class: look,
		children
	}: { label: string; title?: string; face: Snippet; class: string; children: Snippet } = $props();
	let open = $state(false);
	let root = $state<HTMLElement>();
	let button = $state<HTMLElement>();
</script>

<svelte:window
	onpointerdown={(e) => {
		if (open && !root?.contains(e.target as Node)) open = false;
	}}
/>
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={root}
	class="no-print relative"
	onkeydown={(e) => {
		if (e.key !== 'Escape' || !open) return;
		open = false;
		button?.focus();
	}}
	onfocusout={(e) => {
		if (e.relatedTarget && !root?.contains(e.relatedTarget as Node)) open = false;
	}}
>
	<button
		bind:this={button}
		class={look}
		aria-expanded={open}
		aria-label={label}
		{title}
		onclick={() => (open = !open)}
	>
		{@render face()}
	</button>
	{#if open}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<ul
			class="menu absolute top-full right-0 z-40 mt-1 w-max min-w-44 rounded-md border border-line bg-raised p-1 text-ink shadow-lg"
			onclick={(e) => {
				if ((e.target as Element).closest('a,button')) open = false;
			}}
		>
			{@render children()}
		</ul>
	{/if}
</div>
