<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	/**
	 * Montre la preuve à côté de l'élément cliqué, reliée par un fil.
	 * Un élément se déclare avec `data-item="clé"` et contient un <Source>.
	 * Les positions sont mesurées dans la page : le fil défile avec elle.
	 */
	import { tick, type Snippet } from 'svelte';
	import { measure } from './measure.ts';
	import Proof from './Proof.svelte';
	import { useTab } from './workspace.svelte.ts';

	/** `beside` : la preuve peut s'ouvrir à côté. Sinon toujours dessous (ProofBelow). */
	let { beside = false, children }: { beside?: boolean; children: Snippet } = $props();
	const tab = useTab();
	/** Largeur du panneau de preuve et du fil, en px (26 et 3,5 rem). */
	const GAP = 56;
	const watchWidth = measure((w) => (tab.side = beside && w >= 880));
	let box = $state<HTMLElement>();
	let card = $state<HTMLElement>();
	let top = $state(0);
	let room = $state(0);
	let wires = $state.raw<{ d: string; y: number }[]>([]);
	let start = $state(0);

	const open = $derived(!!tab.proof?.rows.length);

	function place() {
		const item = box?.querySelector(`[data-item="${tab.proof?.key}"]`);
		if (!item || !card || !box) {
			wires = [];
			room = 0;
			return;
		}
		const base = box.getBoundingClientRect().top;
		const at = item.getBoundingClientRect();
		top = at.top - base;
		room = top + card.offsetHeight;
		start = Math.min(at.height / 2, 24);
		const origin = card.getBoundingClientRect().top;
		wires = [...card.querySelectorAll('[data-row]')].map((row) => {
			const to = (row.querySelector('[data-marked]') ?? row).getBoundingClientRect();
			const y = to.top - origin + Math.min(to.height / 2, 14);
			return { d: `M0 ${start}C${GAP / 2} ${start} ${GAP / 2} ${y} ${GAP} ${y}`, y };
		});
	}
	$effect(() => {
		void tab.proof;
		void tab.side;
		void tick().then(place);
	});
	const watchBox = measure(place);

	/** Toute la ligne est cliquable ; au clavier, c'est le bouton de <Source>. */
	function click(e: MouseEvent) {
		const target = e.target as Element;
		if (target.closest('button,a,input,summary,label') || getSelection()?.toString()) return;
		target.closest('[data-item]')?.querySelector<HTMLElement>('[data-source]')?.click();
	}
</script>

<div {@attach watchWidth} class="relative" style:min-height={open && tab.side ? `${room}px` : ''}>
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		bind:this={box}
		{@attach watchBox}
		class={['min-w-0', open && tab.side && 'pr-[29.5rem] print:pr-0']}
		onclick={click}
	>
		{@render children()}
	</div>
	{#if open && tab.side}
		<aside
			bind:this={card}
			class="no-print absolute right-0 w-[26rem] border border-l-4 border-line border-l-accent bg-raised px-4 py-3"
			style:top="{top}px"
			aria-label={L('Proof', 'Preuve')}
		>
			<Proof />
			<svg
				class="pointer-events-none absolute top-0 right-full h-px w-14 overflow-visible"
				aria-hidden="true"
			>
				{#key tab.proof}
					{#each wires as w, i (i)}
						<path
							d={w.d}
							class="thread"
							pathLength="1"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
						/>
						<circle cx={GAP} cy={w.y} r="4" fill="var(--accent)" />
					{/each}
				{/key}
				{#if wires.length}<circle cx="0" cy={start} r="4" fill="var(--accent)" />{/if}
			</svg>
		</aside>
	{/if}
</div>
