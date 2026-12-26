<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { formatDuration } from '#lib/core/date.ts';
	import AuthTable from './AuthTable.svelte';
	import BodyIntegrity from './BodyIntegrity.svelte';
	import ContentView from './ContentView.svelte';
	import DelayChart from './DelayChart.svelte';
	import HopTable from './HopTable.svelte';
	import Iocs from './Iocs.svelte';
	import Linked from './Linked.svelte';
	import LiveDns from './LiveDns.svelte';
	import RouteMap from './RouteMap.svelte';
	import { SECTIONS, sectionLabel, useTab } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	const tab = useTab();
	const took = $derived(
		a.route.total !== null && a.route.total >= 0 ? formatDuration(a.route.total) : ''
	);
	const SECTION = 'mb-14 scroll-mt-16 @5xl:scroll-mt-6';
</script>

<div class="@5xl:grid @5xl:grid-cols-[10.5rem_minmax(0,1fr)] @5xl:gap-x-10">
	<nav
		aria-label={L(`Sections of ${tab.title}`, `Rubriques de ${tab.title}`)}
		class="no-print sticky top-0 z-20 -mx-4 mb-6 flex gap-5 overflow-x-auto border-b border-line bg-page px-4 @3xl:-mx-6 @3xl:px-6 @5xl:top-6 @5xl:mx-0 @5xl:mb-0 @5xl:flex-col @5xl:gap-0 @5xl:self-start @5xl:border-0 @5xl:px-0"
	>
		{#each SECTIONS as s (s)}
			<button
				class={[
					'border-b-2 py-2 text-left text-sm whitespace-nowrap @5xl:border-b-0 @5xl:border-l-2 @5xl:px-3 @5xl:py-1.5 @5xl:text-base',
					tab.section === s
						? 'border-accent font-semibold text-ink'
						: 'border-transparent text-muted hover:text-ink @5xl:border-line'
				]}
				aria-current={tab.section === s ? 'true' : undefined}
				onclick={() => tab.jump(s)}
			>
				{sectionLabel(s)}
			</button>
		{/each}
	</nav>
	<div class="min-w-0">
		<Linked>
			<section class={SECTION} data-section="auth">
				<h2 class="mb-3 text-3xl">{sectionLabel('auth')}</h2>
				<AuthTable {a} />
				<BodyIntegrity {a} />
				<LiveDns {a} />
			</section>
			<section class={SECTION} data-section="route">
				<h2 class="mb-3 text-3xl">{sectionLabel('route')}</h2>
				{#if a.route.hops.length}
					<p class="mb-4">
						{L(
							`${a.route.hops.length} server${a.route.hops.length > 1 ? 's' : ''} crossed${took ? ` in ${took}` : ''}, from first to last.`,
							`${a.route.hops.length} serveur${a.route.hops.length > 1 ? 's traversés' : ' traversé'}${took ? ` en ${took}` : ''}, du premier au dernier.`
						)}
						{#if a.route.total !== null && a.route.total < 0}<strong class="text-crit-ink">
								{L('The timestamps contradict each other.', 'Les horodatages se contredisent.')}
							</strong>{/if}
						{#if !a.route.edge}{L(
								'No entry from outside was recognised.',
								"Aucune entrée depuis l'extérieur n'a été reconnue."
							)}{/if}
					</p>
					<RouteMap route={a.route} />
					<div class="mt-6"><HopTable hops={a.route.hops} /></div>
					<h3 class="mt-9 title">{L('Wait before each hop', 'Attente avant chaque saut')}</h3>
					<DelayChart hops={a.route.hops} />
				{:else}<p>
						{L(
							'No Received field: the message never travelled, or the copy is partial.',
							"Aucun champ Received : le message n'a pas circulé, ou la copie est partielle."
						)}
					</p>{/if}
			</section>
			<section class={SECTION} data-section="content">
				<h2 class="mb-3 text-3xl">{sectionLabel('content')}</h2>
				<ContentView {a} />
			</section>
			<section class={SECTION} data-section="iocs">
				<h2 class="mb-3 text-3xl">{sectionLabel('iocs')}</h2>
				<Iocs {a} />
			</section>
		</Linked>
	</div>
</div>
