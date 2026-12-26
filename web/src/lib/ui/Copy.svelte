<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { Check, Copy } from '@lucide/svelte';
	let {
		text,
		label = L('Copy', 'Copier'),
		bare = false
	}: { text: string | (() => string); label?: string; bare?: boolean } = $props();
	let result = $state<'' | 'ok' | 'ko'>('');
	async function copy() {
		try {
			await navigator.clipboard.writeText(typeof text === 'string' ? text : text());
			result = 'ok';
		} catch {
			result = 'ko';
		}
		setTimeout(() => (result = ''), 1800);
	}
</script>

<button
	type="button"
	class={['no-print', bare ? 'p-1.5 text-muted hover:text-ink' : 'quiet']}
	onclick={copy}
	aria-label={bare ? label : undefined}
>
	{#if result === 'ok'}<Check size={16} />{:else}<Copy size={16} />{/if}
	{#if !bare}{result === 'ok'
			? L('Copied', 'Copié')
			: result === 'ko'
				? L('Copy refused', 'Copie refusée')
				: label}{/if}
</button>
<span role="status" class="sr-only">{result === 'ok' ? L('Copied', 'Copié') : ''}</span>
