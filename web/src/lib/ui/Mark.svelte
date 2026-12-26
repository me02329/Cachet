<script lang="ts">
	/** Le signe de app.html (icône). `tile` : sur sa pastille, aux couleurs du thème. */
	let { size = 28, tile = false }: { size?: number; tile?: boolean } = $props();
</script>

<svg
	viewBox={tile ? '0 0 64 64' : '6 9 58 46'}
	width={tile ? size : (size * 58) / 46}
	height={size}
	aria-hidden="true"
>
	{#if tile}<rect width="64" height="64" rx="14" fill="var(--accent)" />{/if}
	<g fill="none" stroke={tile ? 'var(--accent-contrast)' : 'currentColor'} stroke-width="8">
		<path d="M43.55 19.79A19 19 0 1 0 43.55 44.21" /><path d="M29 32H64" stroke-width="6" />
	</g>
	<circle cx="29" cy="32" r="6.5" fill={tile ? 'var(--accent-contrast)' : 'currentColor'} />
</svg>
