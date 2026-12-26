<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { steps } from '#lib/core/lessons.ts';
	import {
		ArrowLeft,
		ArrowRight,
		BadgeCheck,
		Check,
		Clock,
		MapPin,
		MessageCircleQuestionMark,
		Reply,
		Scale,
		UserRound,
		X
	} from '@lucide/svelte';
	import Marked from './Marked.svelte';
	import { useTab } from './workspace.svelte.ts';

	let { onpractice }: { onpractice: () => void } = $props();
	const tab = useTab();
	const ICONS = [UserRound, BadgeCheck, Reply, MapPin, Clock, MessageCircleQuestionMark];
	const list = $derived(steps());
	const step = $derived(list[tab.step]!);
	const Icon = $derived(ICONS[tab.step]!);
</script>

<div class="overflow-hidden rounded-xl bg-accent-soft">
	<!-- Les six questions, comme les cases d'un parcours. -->
	<ol class="grid grid-cols-6 gap-1 p-2 @3xl:gap-2 @3xl:p-3">
		{#each list as s, i (i)}
			{const Small = $derived(ICONS[i]!)}
			<li>
				<button
					class={[
						'flex h-full w-full flex-col items-center gap-1.5 rounded-lg px-1 py-3 text-center text-sm leading-tight font-medium',
						i === tab.step ? 'bg-accent text-accent-contrast' : 'text-ink hover:bg-raised'
					]}
					aria-label="{i + 1}. {s.title}"
					aria-current={i === tab.step ? 'step' : undefined}
					onclick={() => (tab.step = i)}
				>
					<Small size={22} />
					<span class="hidden @3xl:block">{s.title}</span>
					<span class="@3xl:hidden">{i + 1}</span>
				</button>
			</li>
		{/each}
	</ol>
	{#key tab.step}
		<div class="arrive px-4 pt-4 pb-6 @3xl:px-10 @3xl:pt-8" data-step={tab.step + 1}>
			<div class="flex items-start gap-5 @3xl:gap-8">
				<span
					class="hidden size-24 shrink-0 place-items-center rounded-full bg-accent text-accent-contrast @3xl:grid"
				>
					<Icon size={46} strokeWidth={1.6} />
				</span>
				<div class="min-w-0">
					<h3 class="font-display text-3xl font-semibold @3xl:text-4xl">{step.title}</h3>
					<p class="mt-1">
						{L('Look at', 'Regarder')}
						<span class="rounded-xs bg-raised px-1.5 py-0.5 code font-semibold">{step.where}</span>
					</p>
					<p class="mt-3 max-w-[64ch] text-lg">{step.why}</p>
				</div>
			</div>
			<div class="mt-6 grid gap-4 @3xl:grid-cols-2">
				<div class="min-w-0 rounded-lg bg-good px-4 py-3.5">
					<p class="mb-2 flex items-center gap-2 font-semibold text-good-ink">
						<Check size={20} />{L('Normal', 'Normal')}
					</p>
					<Marked code={step.good.code} tone="good" />
					<p class="mt-2">{step.good.note}</p>
				</div>
				<div class="min-w-0 rounded-lg bg-crit px-4 py-3.5">
					<p class="mb-2 flex items-center gap-2 font-semibold text-crit-ink">
						<X size={20} />{L('Suspicious', 'Suspect')}
					</p>
					<Marked code={step.bad.code} tone="bad" />
					<p class="mt-2">{step.bad.note}</p>
				</div>
			</div>
			<p class="mt-4 flex gap-3 rounded-lg bg-raised px-4 py-3.5">
				<Scale size={20} class="mt-0.5 shrink-0 text-link" />
				<span>
					<strong>{L('Not always bad.', 'Pas forcément mauvais.')}</strong>
					{step.fair}
				</span>
			</p>
		</div>
	{/key}
	<div class="flex justify-between gap-3 px-4 pb-5 @3xl:px-10 @3xl:pb-7">
		<button class="btn" disabled={tab.step === 0} onclick={() => tab.step--}>
			<ArrowLeft size={17} />{L('Previous', 'Précédente')}
		</button>
		{#if tab.step < list.length - 1}
			<button class="btn btn-main" onclick={() => tab.step++}>
				{L('Next question', 'Question suivante')}<ArrowRight size={17} />
			</button>
		{:else}
			<button class="btn btn-main" onclick={onpractice}>
				{L('Practise now', 'S’exercer maintenant')}<ArrowRight size={17} />
			</button>
		{/if}
	</div>
</div>
