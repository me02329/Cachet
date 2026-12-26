<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { formatHeader } from '#lib/core/format.ts';
	import type { Header } from '#lib/core/headers.ts';
	import { TOKEN_CLASS } from './labels';

	/** `mark` : passage recherché ; sa ligne est surlignée. */
	let { h, mark = '' }: { h: Header; mark?: string } = $props();
	const lines = $derived(
		formatHeader(h).map((tokens) => ({
			tokens,
			on:
				!!mark &&
				tokens
					.map((t) => t.text)
					.join('')
					.toLowerCase()
					.includes(mark.toLowerCase())
		}))
	);
</script>

{#each lines as line, i (i)}
	<span
		class={[
			'block',
			i > 0 && h.key !== 'subject' && 'pl-5',
			line.on && 'rounded-sm bg-raised shadow-[-3px_0_0_var(--accent)]'
		]}
		data-marked={line.on ? '' : undefined}
	>
		{#each line.tokens as t, j (j)}{#if t.kind === 'blob' && t.text.length > 28}<span
					class="text-muted"
					title={t.text}
				>
					{t.text.slice(0, 20)}… ({t.text.length}
					{L('characters', 'caractères')})
				</span>{:else}<span class={TOKEN_CLASS[t.kind]}>{t.text}</span>{/if}{/each}
	</span>
{:else}<span class="text-muted">{L('(empty)', '(vide)')}</span>{/each}
