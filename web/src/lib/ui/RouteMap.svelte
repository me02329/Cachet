<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Route } from '#lib/core/received.ts';

	let { route }: { route: Route } = $props();
	let room = $state(760);
	const Y = 74;
	const short = (s: string | null) => {
		const t = s ?? '?';
		const half = Math.floor(STEP / 16);
		return t.length > half * 2 + 1 ? `${t.slice(0, half)}…${t.slice(-half)}` : t;
	};
	/** Machines du trajet : l'origine, puis chaque serveur récepteur. */
	const nodes = $derived.by(() => {
		const { hops } = route;
		const origin = hops[0];
		const list = hops.map((h) => ({
			name: h.by,
			ip: '',
			trusted: h.trusted,
			hop: h.n,
			src: h.header.index
		}));
		if (origin && (origin.helo || origin.ip || origin.rdns))
			list.unshift({
				name: origin.rdns ?? origin.helo ?? origin.ip,
				ip: origin.ip ?? '',
				trusted: false,
				hop: 0,
				src: origin.header.index
			});
		return list;
	});
	const STEP = $derived(Math.min(190, Math.max(132, room / Math.max(1, nodes.length))));
	const shift = $derived(nodes.length - route.hops.length);
	const width = $derived(Math.max(1, nodes.length) * STEP);
	const edgeX = $derived(
		route.edge ? (route.hops.indexOf(route.edge) + shift) * STEP + STEP / 2 - 38 : null
	);
	const color = {
		encrypted: 'var(--good-ink)',
		cleartext: 'var(--crit-ink)',
		internal: 'var(--field)',
		unknown: 'var(--field)'
	} as const;
	const label = $derived({
		encrypted: L('encrypted', 'chiffré'),
		cleartext: L('cleartext', 'en clair'),
		internal: L('internal', 'interne'),
		unknown: L('not stated', 'non précisé')
	});
</script>

<div bind:clientWidth={room}></div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="w-fit max-w-full overflow-x-auto border border-line bg-raised"
	tabindex="0"
	role="region"
	aria-label={L('Route diagram, horizontal scrolling', 'Schéma du trajet, défilement horizontal')}
>
	<svg
		viewBox="0 0 {width} 170"
		{width}
		height="170"
		role="img"
		aria-label={L(
			`Route of the message: ${nodes.map((n) => n.name ?? 'unknown').join(', then ')}`,
			`Trajet du message : ${nodes.map((n) => n.name ?? 'inconnu').join(', puis ')}`
		)}
		class="mx-auto block"
	>
		{#if edgeX !== null}
			<rect x={edgeX} y="0" width={width - edgeX} height="170" fill="var(--good)" opacity="0.5" />
			<line
				x1={edgeX}
				x2={edgeX}
				y1="0"
				y2="96"
				stroke="var(--good-ink)"
				stroke-width="1.5"
				stroke-dasharray="6 4"
			/>
			<text x={edgeX + 8} y="18" font-size="11" font-weight="600">
				{L('Observed on reception', 'Constaté à la réception')}
			</text>
			<text x={edgeX - 8} y="18" font-size="11" font-weight="600" text-anchor="end">
				{L('Claimed by the sender', "Déclaré par l'émetteur")}
			</text>
		{/if}
		{#each nodes as node, i (i)}
			{const x = $derived(i * STEP + STEP / 2)}
			{#if i > 0}
				{const hop = $derived(route.hops[i - shift]!)}
				<line
					x1={x - STEP + 21}
					x2={x - 21}
					y1={Y}
					y2={Y}
					stroke={color[hop.encryption]}
					stroke-width="2"
					stroke-dasharray={hop.encryption === 'encrypted' ? undefined : '5 4'}
				/>
				<text x={x - STEP / 2} y={Y - 22} font-size="10.5" text-anchor="middle" class="soft">
					{hop.tls ?? label[hop.encryption]}
				</text>
			{/if}
			<g data-src={node.src}>
				<!-- Double cercle, comme un cachet : ce serveur-là a constaté. -->
				{#if node.trusted}<circle cx={x} cy={Y} r="19" fill="none" stroke="var(--good-ink)" />{/if}
				<circle
					cx={x}
					cy={Y}
					r="15"
					fill={node.trusted ? 'var(--good)' : 'var(--raised)'}
					stroke={node.trusted ? 'var(--good-ink)' : 'var(--ink)'}
					stroke-width="2"
				/>
				<text {x} y={Y + 4.5} font-size="12" font-weight="700" text-anchor="middle">
					{node.hop || '•'}
				</text>
				<text {x} y={Y + 38} font-size="11.5" font-weight="600" text-anchor="middle">
					{short(node.name)}<title>{node.name}</title>
				</text>
				<text {x} y={Y + 55} font-size="10.5" text-anchor="middle" class="soft">
					{node.ip ? short(node.ip) : i === 0 ? L('origin', 'origine') : ''}
				</text>
				{#if i > 0 && route.hops[i - shift]?.ip && i > 1}
					<text {x} y={Y + 55} font-size="10.5" text-anchor="middle" class="soft">
						{L('from', 'depuis')}
						{short(route.hops[i - shift]!.ip)}
					</text>
				{/if}
			</g>
		{/each}
		{#if nodes.length > 1}
			<circle
				class="courier"
				cx={STEP / 2}
				cy={Y}
				r="6"
				fill="var(--accent)"
				style:--distance="{(nodes.length - 1) * STEP}px"
			/>
		{/if}
	</svg>
</div>
<p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
	<span>{L('Solid line: encrypted', 'Trait plein : chiffré')}</span><span>
		{L(
			'Dashes: internal, cleartext or not stated (see the label)',
			"Tirets : interne, en clair ou non précisé (voir l'étiquette)"
		)}
	</span>
</p>
