<script lang="ts">
	import { Check, Minus, TriangleAlert, X } from '@lucide/svelte';
	import { resultInk, resultLabel } from './labels';
	let { result, label = resultLabel(result) }: { result: string; label?: string } = $props();
	const ink = $derived(resultInk(result));
</script>

<span
	class={['inline-flex items-center gap-1.5 font-semibold whitespace-nowrap', ink]}
	title={result}
>
	{#if ink === 'text-good-ink'}<Check size={16} strokeWidth={2.6} />
	{:else if ink === 'text-crit-ink'}<X size={16} strokeWidth={2.6} />
	{:else if ink === 'text-mid-ink'}<TriangleAlert size={16} />
	{:else}<Minus size={16} />{/if}
	{label}
</span>
