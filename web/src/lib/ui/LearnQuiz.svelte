<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { choices, excerpt, exercises } from '#lib/core/lessons.ts';
	import { SAMPLES } from '#lib/core/samples.ts';
	import { ArrowRight, Check, FileSearch, Mail, RotateCcw, X } from '@lucide/svelte';
	import { useTab, workspace } from './workspace.svelte.ts';

	const tab = useTab();
	const id = $props.id();
	const list = $derived(exercises());
	const e = $derived(list[tab.exercise]);
	const given = $derived(tab.answers[tab.exercise]);
	const score = $derived(list.filter((x, i) => tab.answers[i] === x.answer).length);
	function openSample(name: string) {
		const s = SAMPLES.find((x) => x.id === name)!;
		workspace.openAll([{ input: s.raw, label: s.title }]);
	}
</script>

<div class="rounded-xl bg-accent-soft p-4 @3xl:p-8">
	<ol class="mb-5 flex gap-2" aria-label={L('Progress', 'Progression')}>
		{#each list as x, i (i)}
			{const done = $derived(tab.answers[i])}
			<li class="flex-1">
				<button
					class={[
						'flex h-9 w-full items-center justify-center gap-1.5 rounded-md font-semibold',
						done === undefined
							? 'bg-raised text-ink'
							: done === x.answer
								? 'bg-good-ink text-page'
								: 'bg-crit-ink text-page',
						i === tab.exercise && 'ring-2 ring-accent ring-offset-2 ring-offset-accent-soft'
					]}
					aria-label={L(`Exercise ${i + 1}`, `Exercice ${i + 1}`)}
					aria-current={i === tab.exercise ? 'step' : undefined}
					onclick={() => (tab.exercise = i)}
				>
					{i + 1}{#if done !== undefined}{#if done === x.answer}<Check size={16} />{:else}<X
								size={16}
							/>{/if}{/if}
				</button>
			</li>
		{/each}
	</ol>
	{#if e}
		{#key tab.exercise}
			<div class="arrive" data-exercise={e.sample}>
				<h3 class="font-display text-2xl font-semibold @3xl:text-3xl" id="{id}-q">{e.intro}</h3>
				<!-- Le message, comme une lettre sortie de son enveloppe. -->
				<div class="mt-4 overflow-hidden rounded-lg bg-raised">
					<p class="flex items-center gap-2 bg-accent px-4 py-2 text-sm text-accent-contrast">
						<Mail size={16} />{L('What the headers say', 'Ce que disent les en-têtes')}
					</p>
					<div class="px-4 py-3.5 code leading-relaxed whitespace-pre-wrap">
						{#each excerpt(e).split('\n') as line, i (i)}
							{const m = $derived(/^([\w-]+:)(.*)$/.exec(line))}
							<div>
								{#if m}<strong class="text-name">{m[1]}</strong>{m[2]}{:else}{line}{/if}
							</div>
						{/each}
					</div>
				</div>
				<div class="mt-5 grid gap-2.5 @2xl:grid-cols-3" role="group" aria-labelledby="{id}-q">
					{#each choices() as c, n (n)}
						{const right = $derived(given !== undefined && n === e.answer)}
						{const wrong = $derived(given === n && n !== e.answer)}
						<button
							class={[
								'flex min-h-14 items-center justify-center gap-2 rounded-lg border-2 px-3 py-2 text-lg font-semibold',
								right
									? 'border-good-ink bg-good text-good-ink'
									: wrong
										? 'border-crit-ink bg-crit text-crit-ink'
										: 'border-transparent bg-raised text-ink hover:border-accent'
							]}
							aria-pressed={given === n}
							onclick={() => (tab.answers[tab.exercise] = n)}
						>
							{#if right}<Check size={20} />{:else if wrong}<X size={20} />{/if}{c}
						</button>
					{/each}
				</div>
				<div role="status">
					{#if given !== undefined}
						<div
							class={[
								'arrive mt-5 rounded-lg px-4 py-3.5',
								given === e.answer ? 'bg-good' : 'bg-crit'
							]}
						>
							<strong class={['text-lg', given === e.answer ? 'text-good-ink' : 'text-crit-ink']}>
								{given === e.answer
									? L('Well spotted.', 'Bien vu.')
									: L(
											`The answer: ${choices()[e.answer]}.`,
											`La réponse : ${choices()[e.answer]}.`
										)}
							</strong>
							<p class="mt-1 max-w-[72ch]">{e.why}</p>
						</div>
					{/if}
				</div>
				{#if given !== undefined}
					<div class="mt-4 flex flex-wrap justify-between gap-3">
						<button class="btn" onclick={() => openSample(e.sample)}>
							<FileSearch size={17} />{L(
								'Open this message in Cachet',
								'Ouvrir ce message dans Cachet'
							)}
						</button>
						<button class="btn btn-main" onclick={() => tab.exercise++}>
							{tab.exercise < list.length - 1
								? L('Next message', 'Message suivant')
								: L('See my score', 'Voir mon score')}<ArrowRight size={17} />
						</button>
					</div>
				{/if}
			</div>
		{/key}
	{:else}
		<div class="arrive py-6 text-center">
			<p class="font-display text-7xl font-semibold text-accent">{score}/{list.length}</p>
			<p class="mx-auto mt-2 max-w-[48ch] text-lg">
				{score === list.length
					? L(
							'You read headers like a pro. Keep the reflex of calling when money is involved.',
							"Vous lisez les en-têtes comme un pro. Gardez le réflexe d'appeler dès qu'il s'agit d'argent."
						)
					: L(
							'Go back to the red ones: each explanation names the line to look at first.',
							'Revenez sur les rouges : chaque explication nomme la ligne à regarder en premier.'
						)}
			</p>
			<button
				class="mt-5 btn"
				onclick={() => {
					tab.answers = [];
					tab.exercise = 0;
				}}
			>
				<RotateCcw size={17} />{L('Start again', 'Recommencer')}
			</button>
		</div>
	{/if}
</div>
