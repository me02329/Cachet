<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { formatDate, formatDuration } from '#lib/core/date.ts';
	import type { Hop } from '#lib/core/received.ts';
	import { measure } from './measure.ts';

	let { hops }: { hops: Hop[] } = $props();
	let width = $state(640);
	const watchWidth = measure((w) => (width = w));
	let hover = $state<number | null>(null);

	const rows = $derived(hops.filter((h) => h.delay !== null));
	const ROW = 34;
	const TOP = 26;
	const TICKS = $derived<[number, string][]>([
		[1, '1 s'],
		[60, '1 min'],
		[3600, '1 h'],
		[86400, L('1 d', '1 j')],
		[2592000, L('30 d', '30 j')]
	]);
	const left = $derived(width < 520 ? 74 : 230);
	const right = 92;
	const max = $derived(Math.max(60, ...rows.map((r) => Math.abs(r.delay!) / 1000)));
	const domain = $derived(TICKS.find(([t]) => t >= max)?.[0] ?? max);
	/** Échelle logarithmique : une attente de 3 h n'écrase pas les sauts d'une seconde. */
	const x = (s: number) =>
		left + (Math.log10(1 + Math.max(0, s)) / Math.log10(1 + domain)) * (width - left - right);
	const height = $derived(TOP + rows.length * ROW + 6);
	const name = (h: Hop) => {
		const t = h.by ?? '?';
		return t.length > 25 ? `${t.slice(0, 12)}…${t.slice(-12)}` : t;
	};
	const current = $derived(rows.find((r) => r.n === hover));
</script>

{#if rows.length}
	<div {@attach watchWidth} class="min-w-0">
		<svg
			{width}
			{height}
			role="group"
			aria-label={L(
				'Time elapsed before each hop, logarithmic scale',
				'Temps écoulé avant chaque saut, échelle logarithmique'
			)}
			class="block"
		>
			{#each TICKS.filter(([t]) => t <= domain) as [t, label] (t)}
				<line x1={x(t)} x2={x(t)} y1={TOP - 6} y2={height} stroke="var(--line)" />
				<text x={x(t)} y="13" font-size="11" text-anchor="middle" class="soft">{label}</text>
			{/each}
			<line x1={left} x2={left} y1={TOP - 6} y2={height} stroke="var(--field)" />
			{#each rows as r, i (r.n)}
				{const y = $derived(TOP + i * ROW + ROW / 2)}
				{const s = $derived(r.delay! / 1000)}
				{const back = $derived(s < 0)}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<g
					role="img"
					tabindex="0"
					aria-label={L(
						`Hop ${r.n}, ${r.by ?? 'unknown server'}: ${formatDuration(r.delay!)}`,
						`Saut ${r.n}, ${r.by ?? 'serveur inconnu'} : ${formatDuration(r.delay!)}`
					)}
					onpointerenter={() => (hover = r.n)}
					onpointerleave={() => (hover = null)}
					onfocus={() => (hover = r.n)}
					onblur={() => (hover = null)}
				>
					<rect
						x="0"
						y={y - ROW / 2}
						{width}
						height={ROW}
						fill={hover === r.n ? 'var(--sunken)' : 'transparent'}
					/>
					<text x="0" y={y + 4} font-size="12">
						{width < 520 ? L(`Hop ${r.n}`, `Saut ${r.n}`) : `${r.n}. ${name(r)}`}
					</text>
					<line
						x1={left}
						x2={x(Math.abs(s))}
						y1={y}
						y2={y}
						stroke={back ? 'var(--crit-ink)' : 'var(--link)'}
						stroke-width="2"
						stroke-dasharray={back ? '5 4' : undefined}
					/>
					<circle
						cx={x(Math.abs(s))}
						cy={y}
						r="5.5"
						fill={back ? 'var(--crit-ink)' : 'var(--link)'}
						stroke="var(--page)"
						stroke-width="2"
					/>
					<text x={x(Math.abs(s)) + 11} y={y + 4} font-size="12" font-weight="600">
						{formatDuration(r.delay!)}
					</text>
				</g>
			{/each}
		</svg>
		<p class="min-h-10 text-sm text-muted" aria-live="off">
			{#if current}
				<strong class="text-ink">{formatDuration(current.delay!)}</strong>
				{L('before reception by', 'avant réception par')}
				{current.by ?? '?'}, {current.date
					? formatDate(current.date.epoch, current.date.offset)
					: ''}
			{:else}
				{L(
					'Logarithmic scale. Dashes: timestamp earlier than the previous hop.',
					'Échelle logarithmique. Tirets : horodatage antérieur au saut précédent.'
				)}
			{/if}
		</p>
	</div>
{:else}
	<p class="text-sm text-muted">
		{L(
			'At least two dated hops are needed to measure a delay.',
			'Il faut au moins deux sauts datés pour mesurer une attente.'
		)}
	</p>
{/if}
