<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	/**
	 * Met une analyse face aux en-têtes et relie par un fil l'élément actif à ses champs d'origine.
	 * Un élément se déclare avec `data-src="3,7"` et, au besoin, `data-mark="spf="`.
	 */
	import type { Analysis } from '#lib/core/analyze.ts';
	import { tick, type Snippet } from 'svelte';
	import Lines from './Lines.svelte';
	import { session } from './session.svelte.ts';

	let { a, paired, children }: { a: Analysis; paired: boolean; children: Snippet } = $props();

	interface Link {
		/** Éléments de l'analyse concernés ; le fil part du premier. */
		els: Element[];
		rows: number[];
		mark: string;
	}
	let content = $state<HTMLElement>();
	let pane = $state<HTMLElement>();
	let link = $state.raw<Link | null>(null);
	let cited = $state.raw<Set<number>>(new Set());
	let paths = $state.raw<{ d: string; x: number; y: number }[]>([]);
	let start = $state.raw<{ x: number; y: number } | null>(null);

	const rowsOf = (el: Element) =>
		(el.getAttribute('data-src') ?? '')
			.split(',')
			.filter(Boolean)
			.map(Number)
			.sort((x, y) => x - y);
	const sources = () => [...(content?.querySelectorAll('[data-src]') ?? [])];
	const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

	const onScreen = (el: Element) => {
		const r = el.getBoundingClientRect();
		return r.bottom > 0 && r.top < innerHeight;
	};
	function draw() {
		paths = [];
		start = null;
		const el = link?.els.find((x) => x.isConnected && onScreen(x));
		if (!link || !el || !pane?.getClientRects().length || !content) return;
		const from = el.getBoundingClientRect();
		const box = pane.getBoundingClientRect();
		const x = Math.min(from.right, content.getBoundingClientRect().right);
		const y = clamp(from.top + Math.min(from.height / 2, 24), 6, innerHeight - 6);
		const end = box.left;
		start = { x, y };
		paths = link.rows.flatMap((i) => {
			const row = pane!.querySelector(`[data-row="${i}"]`);
			if (!row) return [];
			const to = (row.querySelector('[data-marked]') ?? row).getBoundingClientRect();
			const ty = clamp(to.top + Math.min(to.height / 2, 14), box.top + 8, box.bottom - 8);
			const bend = Math.max(24, (end - x) / 2);
			return [{ d: `M${x} ${y}C${x + bend} ${y} ${end - bend} ${ty} ${end} ${ty}`, x: end, y: ty }];
		});
	}

	/** Un point du schéma passe par sa ligne de tableau : le fil ne traverse pas le dessin. */
	function toLink(el: Element): Link {
		const twins = el.closest('svg')
			? sources().filter(
					(x) => !x.closest('svg') && x.getAttribute('data-src') === el.getAttribute('data-src')
				)
			: [];
		return { els: [...twins, el], rows: rowsOf(el), mark: el.getAttribute('data-mark') ?? '' };
	}

	async function pull(next: Link, scroll: boolean) {
		link = next;
		await tick();
		const first = next.rows.length
			? pane?.querySelector<HTMLElement>(`[data-row="${Math.min(...next.rows)}"]`)
			: null;
		if (scroll && first && pane) {
			const top = first.offsetTop;
			const visible =
				top >= pane.scrollTop + 40 &&
				top + first.offsetHeight <= pane.scrollTop + pane.clientHeight;
			if (!visible) pane.scrollTop = Math.max(0, top - pane.clientHeight / 4);
		}
		draw();
	}
	function fromContent(e: Event) {
		const el = (e.target as Element).closest('[data-src]');
		if (!el || link?.els.at(-1) === el) return;
		void pull(toLink(el), true);
	}
	function fromPane(e: Event) {
		const row = (e.target as Element).closest('[data-row]');
		if (!row) return;
		const index = Number(row.getAttribute('data-row'));
		const els = sources().filter((el) => rowsOf(el).includes(index));
		if (!els.length) return;
		// Le pointeur glisse d'un mot à l'autre dans la même ligne : le fil reste en place.
		const same =
			link?.rows.length === 1 &&
			link.rows[0] === index &&
			link.els.length === els.length &&
			els.every((el, i) => el === link!.els[i]);
		if (same && e.type !== 'click') return;
		if (e.type === 'click') els[0]!.scrollIntoView({ block: 'nearest' });
		void pull({ els, rows: [index], mark: els[0]!.getAttribute('data-mark') ?? '' }, false);
	}

	// À l'ouverture d'une vue, un premier fil montre d'emblée le lien.
	$effect(() => {
		void a;
		void session.view;
		const wanted = session.wanted;
		link = null;
		if (!paired) return;
		void tick().then(() => {
			const all = sources();
			cited = new Set(all.flatMap(rowsOf));
			const el = all.find((x) => wanted && x.getAttribute('data-id') === wanted) ?? all[0];
			if (!el) return draw();
			if (wanted) el.scrollIntoView({ block: 'center' });
			void pull(toLink(el), true);
		});
	});
	$effect(() => {
		const els = link?.els ?? [];
		for (const el of els) el.setAttribute('data-on', '');
		return () => {
			for (const el of els) el.removeAttribute('data-on');
		};
	});
	// Des résultats peuvent arriver après coup (DNS, empreintes) : la page bouge, le fil suit.
	$effect(() => {
		if (!content || !paired) return;
		const watch = new ResizeObserver(() => {
			cited = new Set(sources().flatMap(rowsOf));
			draw();
		});
		watch.observe(content);
		return () => watch.disconnect();
	});
</script>

<svelte:window onscrollcapture={draw} onresize={draw} />

<div class={paired ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_25rem] xl:gap-x-14' : ''}>
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		bind:this={content}
		class="min-w-0"
		onpointerover={fromContent}
		onfocusin={fromContent}
		onclick={fromContent}
	>
		{@render children()}
	</div>
	{#if paired}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
		<div
			bind:this={pane}
			role="region"
			tabindex="0"
			aria-label={L('Original headers', "En-têtes d'origine")}
			class="no-print sticky top-4 hidden h-[calc(100vh-2rem)] overflow-y-auto border border-line bg-raised xl:block"
			onpointerover={fromPane}
			onclick={fromPane}
		>
			<h2 class="sticky top-0 z-10 border-b border-line bg-raised px-4 py-2 font-semibold">
				{L('Original headers', "En-têtes d'origine")}
			</h2>
			{#each a.message.headers as h (h.index)}
				{const on = $derived(link?.rows.includes(h.index) ?? false)}
				<div
					data-row={h.index}
					class={[
						'border-l-4 py-1.5 pr-3 pl-3',
						on
							? 'border-accent bg-accent-soft'
							: ['border-transparent', h.index % 2 ? 'bg-stripe' : 'bg-raised'],
						cited.has(h.index) && 'cursor-pointer'
					]}
				>
					<p class="text-sm font-semibold break-words text-name">
						{h.name}{#if cited.has(h.index)}<span
								class="ml-1.5 inline-block size-1.5 rounded-full bg-accent align-middle"
								title={L('Used in this view', 'Utilisé dans cette vue')}
							></span>{/if}
					</p>
					<div class="code text-xs leading-relaxed"><Lines {h} mark={on ? link?.mark : ''} /></div>
				</div>
			{/each}
		</div>
	{/if}
</div>

{#if paired && start && paths.length}
	<svg
		class="no-print pointer-events-none fixed inset-0 z-20 hidden size-full xl:block"
		aria-hidden="true"
	>
		<!-- Le tracé s'anime quand le lien change, pas à chaque défilement. -->
		{#key link}
			{#each paths as p, i (i)}
				<path
					d={p.d}
					class="thread"
					pathLength="1"
					fill="none"
					stroke="var(--accent)"
					stroke-width="2"
				/>
				<circle cx={p.x} cy={p.y} r="4" fill="var(--accent)" />
			{/each}
		{/key}
		<circle cx={start.x} cy={start.y} r="4" fill="var(--accent)" />
	</svg>
{/if}
