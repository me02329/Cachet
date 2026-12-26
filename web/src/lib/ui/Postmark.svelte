<script lang="ts">
	import { i18n, L } from '#lib/i18n.svelte.ts';

	/**
	 * Cachet à date, purement décoratif : il date le message, il ne le certifie pas.
	 * `epoch` est décalé de `offset` minutes pour montrer l'heure écrite par l'expéditeur.
	 */
	let { epoch, offset = 0 }: { epoch: number | null; offset?: number } = $props();
	const id = $props.id();
	const lines = $derived.by(() => {
		if (epoch === null) return null;
		const at = new Date(epoch + offset * 60_000);
		if (Number.isNaN(at.getTime())) return null;
		const part = (o: Intl.DateTimeFormatOptions) =>
			new Intl.DateTimeFormat(i18n.locale === 'fr' ? 'fr-FR' : 'en-GB', { ...o, timeZone: 'UTC' })
				.format(at)
				.replace('.', '')
				.toUpperCase();
		return [
			part({ day: '2-digit' }),
			`${part({ month: 'short' })} ${part({ year: 'numeric' })}`,
			part({ hour: '2-digit', minute: '2-digit' })
		];
	});
	const WAVES = [28, 44, 60, 76, 92];
</script>

<svg viewBox="0 0 300 120" class="postmark" aria-hidden="true">
	<g transform="rotate(-9 60 60)">
		<g class="press" fill="none" stroke="currentColor">
			<circle cx="60" cy="60" r="49" stroke-width="2.5" />
			<circle cx="60" cy="60" r="32" stroke-width="1.25" />
			<path id="{id}-top" d="M23.5 60a36.5 36.5 0 0 1 73 0" stroke="none" />
			<path id="{id}-low" d="M15.5 60a44.5 44.5 0 0 0 89 0" stroke="none" />
			<text font-size="12.5" letter-spacing="2.5" text-anchor="middle">
				<textPath href="#{id}-top" startOffset="50%">CACHET</textPath>
			</text>
			<text font-size="10.5" letter-spacing="1.5" text-anchor="middle">
				<textPath href="#{id}-low" startOffset="50%">{L('OFFLINE', 'HORS LIGNE')}</textPath>
			</text>
			{#if lines}
				<text x="60" y="51" font-size="13" text-anchor="middle">{lines[0]}</text>
				<text x="60" y="65" font-size="13" text-anchor="middle">{lines[1]}</text>
				<text x="60" y="78" font-size="11.5" text-anchor="middle">{lines[2]}</text>
			{:else}
				<circle cx="60" cy="60" r="7" fill="currentColor" stroke="none" />
			{/if}
		</g>
	</g>
	<g fill="none" stroke="currentColor" stroke-width="2.25">
		{#each WAVES as y (y)}
			<path
				class="cancel"
				pathLength="1"
				d="M{y === 28 || y === 92 ? 108 : 118} {y}q11-8 22 0t22 0t22 0t22 0t22 0t22 0t22 0t22 0"
			/>
		{/each}
	</g>
</svg>
