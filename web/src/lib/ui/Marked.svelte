<script lang="ts">
	/** Extrait d'en-têtes ; `**` entoure le passage à voir, teinté selon `tone`. */
	let { code, tone = 'plain' }: { code: string; tone?: 'plain' | 'good' | 'bad' } = $props();
	const TONE = {
		plain: 'bg-accent-soft text-ink',
		good: 'bg-good-ink text-page',
		bad: 'bg-crit-ink text-page'
	};
</script>

<pre
	class="code leading-relaxed whitespace-pre-wrap">{#each code.split('**') as part, i (i)}{#if i % 2}<mark
				class={['rounded-xs px-1 py-px font-semibold', TONE[tone]]}>{part}</mark
			>{:else}{part}{/if}{/each}</pre>
