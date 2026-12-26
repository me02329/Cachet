<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { falseAlarms, falseComfort, scams, signs } from '#lib/core/lessons.ts';
	import {
		ArrowRight,
		Banknote,
		CircleSlash2,
		Cloud,
		CodeXml,
		CornerUpRight,
		Crown,
		Dumbbell,
		IdCard,
		ListX,
		MessagesSquare,
		Package,
		Paperclip,
		PhoneCall,
		ScanEye,
		ShieldX,
		Skull,
		Stamp,
		Undo2,
		UserRoundX
	} from '@lucide/svelte';
	import LearnIp from './LearnIp.svelte';
	import LearnHow from './LearnHow.svelte';
	import LearnQuiz from './LearnQuiz.svelte';
	import LearnSteps from './LearnSteps.svelte';
	import Postmark from './Postmark.svelte';

	let root = $state<HTMLElement>();
	const now = { epoch: Date.now(), offset: -new Date().getTimezoneOffset() };
	const PARTS = $derived([
		['method', L('The six questions', 'Les six questions')],
		['ip', L('Source IP', 'IP source')],
		['signs', L('Signs to spot', 'Signes à repérer')],
		['traps', L('False friends', 'Faux amis')],
		['scams', L('Typical scams', 'Arnaques types')],
		['practice', L('Practice', 'Exercices')],
		['how', L('How it works', 'Comment ça marche')]
	] as const);
	const SIGN_ICONS = [
		ShieldX,
		ScanEye,
		IdCard,
		CircleSlash2,
		CornerUpRight,
		Stamp,
		MessagesSquare,
		Cloud,
		Paperclip,
		ListX,
		Undo2,
		CodeXml
	];
	const SCAM_ICONS = [Banknote, Crown, Package, UserRoundX, Skull];
	const LEVELS = $derived([
		[
			3,
			L('Strong: confirm before you act', 'Forts : confirmer avant d’agir'),
			'bg-crit',
			'text-crit-ink',
			'bg-crit-ink'
		],
		[
			2,
			L('Medium: look for a second sign', 'Moyens : chercher un deuxième signe'),
			'bg-high',
			'text-high-ink',
			'bg-high-ink'
		],
		[
			1,
			L('Weak: only count together', 'Faibles : ne comptent qu’ensemble'),
			'bg-low',
			'text-low-ink',
			'bg-low-ink'
		]
	] as const);
	function go(id: string) {
		const el = root?.querySelector<HTMLElement>(`[data-part="${id}"]`);
		el?.scrollIntoView({ block: 'start' });
		el?.focus({ preventScroll: true });
	}
	const HEAD = 'mb-5 scroll-mt-20 text-3xl outline-none @3xl:text-4xl';
</script>

{#snippet talk(list: [string, string][], fill: string)}
	<dl class="grid gap-5">
		{#each list as [belief, truth] (belief)}
			<div>
				<dt
					class={[
						'relative w-fit max-w-[92%] rounded-2xl rounded-bl-none px-4 py-2.5 text-lg leading-snug font-medium',
						fill
					]}
				>
					{belief}
				</dt>
				<dd class="mt-2 max-w-[60ch] pl-4">{truth}</dd>
			</div>
		{/each}
	</dl>
{/snippet}

<div bind:this={root}>
	<div
		class="relative overflow-hidden rounded-xl bg-accent px-5 py-8 text-accent-contrast @3xl:px-10 @3xl:py-12"
	>
		<div class="relative z-10 max-w-xl">
			<h1 class="text-4xl text-accent-contrast @3xl:text-6xl">
				{L('Make headers talk', 'Faire parler les en-têtes')}
			</h1>
			<p class="mt-3 text-lg">
				{L(
					'Six questions to unmask a fake email, then five messages to train your eye. Ten minutes, no prior knowledge.',
					"Six questions pour démasquer un faux courriel, puis cinq messages pour vous faire l'œil. Dix minutes, sans rien savoir au départ."
				)}
			</p>
			<div class="mt-5 flex flex-wrap gap-3">
				<button class="btn border-transparent text-ink" onclick={() => go('method')}>
					{L('Start', 'Commencer')}<ArrowRight size={17} />
				</button>
				<button
					class="btn border-current bg-transparent text-accent-contrast"
					onclick={() => go('practice')}
				>
					<Dumbbell size={17} />{L('Straight to practice', 'Directement les exercices')}
				</button>
			</div>
		</div>
		<!-- Enveloppe oblitérée, en grand, coupée par le bord. -->
		<div
			class="absolute top-1/2 -right-10 hidden w-[25rem] -translate-y-1/2 -rotate-6 @4xl:block"
			aria-hidden="true"
		>
			<div class="relative aspect-[5/3] rounded-lg bg-raised">
				<svg viewBox="0 0 500 300" class="absolute inset-0 size-full">
					<path d="M0 8L250 170L500 8" fill="none" stroke="var(--line)" stroke-width="3" />
				</svg>
				<div class="absolute top-5 right-8 w-56 text-crit-ink"><Postmark {...now} /></div>
				<div class="absolute bottom-7 left-7 grid gap-2">
					<span class="block h-2.5 w-40 rounded-full bg-accent"></span>
					<span class="block h-2.5 w-28 rounded-full bg-field"></span>
					<span class="block h-2.5 w-32 rounded-full bg-field"></span>
				</div>
			</div>
		</div>
	</div>
	<nav
		aria-label={L('On this page', 'Sur cette page')}
		class="no-print sticky top-0 z-20 -mx-4 mb-8 flex gap-1.5 overflow-x-auto bg-page px-4 py-3 @3xl:-mx-6 @3xl:px-6"
	>
		{#each PARTS as [id, name] (id)}
			<button
				class="rounded-full bg-sunken px-3.5 py-1.5 text-sm font-medium whitespace-nowrap text-ink hover:bg-accent hover:text-accent-contrast"
				onclick={() => go(id)}
			>
				{name}
			</button>
		{/each}
	</nav>

	<div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-16">
		<section>
			<h2 class={HEAD} tabindex="-1" data-part="method">
				{L('The six questions, in order', "Les six questions, dans l'ordre")}
			</h2>
			<LearnSteps onpractice={() => go('practice')} />
		</section>

		<section>
			<h2 class={HEAD} tabindex="-1" data-part="ip">
				{L('Check the source IP', "Vérifier l'IP source")}
			</h2>
			<p class="-mt-2 mb-6 max-w-[68ch] text-lg">
				{L(
					'The IP address that handed the message to your server is the one thing the sender cannot invent. The question: does this server have a reason to send for that domain?',
					"L'adresse IP qui a remis le message à votre serveur est la seule chose que l'expéditeur ne peut pas inventer. La question : ce serveur a-t-il une raison d'envoyer pour ce domaine ?"
				)}
			</p>
			<LearnIp />
		</section>

		<section>
			<h2 class={HEAD} tabindex="-1" data-part="signs">
				{L('Signs to spot', 'Signes à repérer')}
			</h2>
			<p class="-mt-2 mb-6 max-w-[68ch] text-lg">
				{L(
					'Suspicious does not mean fake. Every sign below also exists in honest messages. For each one, look for the ordinary explanation. If you find none, or if several signs add up around a request, confirm through another channel.',
					"Suspect ne veut pas dire faux. Chaque signe ci-dessous existe aussi dans des messages honnêtes. Pour chacun, cherchez l'explication ordinaire. S'il n'y en a pas, ou si plusieurs signes s'ajoutent autour d'une demande, confirmez par un autre canal."
				)}
			</p>
			{#each LEVELS as [weight, name, fill, ink, solid] (weight)}
				<h3 class={['mt-7 mb-3 font-sans text-lg font-bold first-of-type:mt-0', ink]}>{name}</h3>
				<ul class="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
					{#each signs() as s, i (s.sign)}
						{#if s.weight === weight}
							{const Icon = $derived(SIGN_ICONS[i]!)}
							<li class={['min-w-0 rounded-lg p-4', fill]}>
								<div class="flex items-center gap-3">
									<span
										class={[
											'grid size-10 shrink-0 place-items-center rounded-full text-page',
											solid
										]}
									>
										<Icon size={21} />
									</span>
									<strong class="text-lg leading-tight">{s.sign}</strong>
								</div>
								<p class="mt-3 rounded-sm bg-raised px-2.5 py-1.5 code">{s.example}</p>
								<p class="mt-2.5">{s.means}</p>
								<p class="mt-2 text-sm">
									<strong>{L('Can be normal:', 'Peut être normal :')}</strong>
									{s.fair}
								</p>
							</li>
						{/if}
					{/each}
				</ul>
			{/each}
		</section>

		<section>
			<h2 class={HEAD} tabindex="-1" data-part="traps">{L('False friends', 'Faux amis')}</h2>
			<div class="grid gap-x-12 gap-y-10 @3xl:grid-cols-2">
				<div>
					<h3 class="title mb-4">
						{L('Looks bad, is often normal', 'Paraît grave, souvent normal')}
					</h3>
					{@render talk(falseAlarms(), 'bg-low')}
				</div>
				<div>
					<h3 class="title mb-4">
						{L('Looks reassuring, proves nothing', 'Rassure, mais ne prouve rien')}
					</h3>
					{@render talk(falseComfort(), 'bg-high')}
				</div>
			</div>
		</section>

		<section>
			<h2 class={HEAD} tabindex="-1" data-part="scams">
				{L('Typical scams, seen from the headers', 'Arnaques types, vues des en-têtes')}
			</h2>
			<ul class="grid gap-3">
				{#each scams() as [name, seen, act], i (name)}
					{const Icon = $derived(SCAM_ICONS[i]!)}
					<li
						class="grid items-center gap-x-6 gap-y-3 rounded-lg bg-raised p-4 @3xl:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,19rem)] @3xl:p-5"
					>
						<span
							class="grid size-14 place-items-center rounded-full bg-accent text-accent-contrast @3xl:size-[4.5rem]"
						>
							<Icon size={32} strokeWidth={1.7} />
						</span>
						<div class="min-w-0">
							<h3 class="font-sans text-lg font-bold">{name}</h3>
							<p class="mt-0.5">{seen}</p>
						</div>
						<p class="flex gap-2.5 rounded-md bg-good px-3 py-2.5 font-medium">
							<PhoneCall size={19} class="mt-0.5 shrink-0 text-good-ink" />{act}
						</p>
					</li>
				{/each}
			</ul>
		</section>

		<section>
			<h2 class={HEAD} tabindex="-1" data-part="practice">
				{L('Your turn: real or fake?', 'À vous : vrai ou faux ?')}
			</h2>
			<LearnQuiz />
		</section>

		<section>
			<h2 class={HEAD} tabindex="-1" data-part="how">{L('How it works', 'Comment ça marche')}</h2>
			<LearnHow />
		</section>
	</div>
</div>
