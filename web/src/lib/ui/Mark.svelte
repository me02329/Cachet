<script lang="ts">
	/** Le signe de app.html (icône), sans son fond, à la couleur du texte. */
	let { size = 28 }: { size?: number } = $props();
</script>

<svg viewBox="6 9 58 46" width={(size * 58) / 46} height={size} aria-hidden="true">
	<g fill="none" stroke="currentColor" stroke-width="8">
		<path d="M43.55 19.79A19 19 0 1 0 43.55 44.21" /><path d="M29 32H64" stroke-width="6" />
	</g>
	<circle cx="29" cy="32" r="6.5" fill="currentColor" />
</svg>
