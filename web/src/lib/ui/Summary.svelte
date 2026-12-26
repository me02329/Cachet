<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { formatDate, formatDuration } from '#lib/core/date.ts';
	import { summarize } from '#lib/core/summary.ts';
	import Findings from './Findings.svelte';
	import { SEVERITY_FILL, SEVERITY_INK } from './labels';
	import Linked from './Linked.svelte';
	import Postmark from './Postmark.svelte';
	import Result from './Result.svelte';
	import { levelOf, useTab } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	const tab = useTab();
	const level = $derived(levelOf(a));
	const from = $derived(a.from[0]);
	const checks = $derived([
		{ name: 'SPF', result: a.auth.spf?.result, domain: a.auth.spf?.domain },
		{
			name: 'DKIM',
			// La signature qui compte pour DMARC, sinon la première.
			...(({ result, domain } = {} as never) => ({ result, domain }))(
				(a.auth.dkim.find((d) => d.result === 'pass' && d.align !== 'none') ??
					a.auth.dkim[0]) as never
			)
		},
		{ name: 'DMARC', result: a.auth.dmarc?.result, domain: a.fromDomain }
	]);
</script>

<h1 tabindex="-1" class="text-2xl break-words outline-none @2xl:text-3xl">
	{a.subject || L('(no subject)', '(sans objet)')}
</h1>
<p class="mt-1 text-sm break-words text-muted">
	{L('to', 'à')}
	{a.to.map((x) => x.address || x.name).join(', ') ||
		L('no recipient', 'destinataire absent')}{a.date
		? `, ${L('on', 'le')} ${formatDate(a.date.epoch, a.date.offset)}`
		: ''}
</p>

<section
	aria-label="Conclusion"
	class={['mt-4 flex items-center gap-6 px-5 py-4 @2xl:px-6 @2xl:py-5', SEVERITY_FILL[level]]}
>
	<div class="min-w-0 flex-1">
		<p
			class={[
				'font-display text-3xl leading-tight font-semibold @2xl:text-4xl',
				SEVERITY_INK[level]
			]}
		>
			{a.verdict.title}
		</p>
		<p class="mt-1 max-w-[66ch]">{a.verdict.text}</p>
	</div>
	<div class={['hidden w-52 shrink-0 @3xl:block', SEVERITY_INK[level]]}>
		<Postmark epoch={a.date?.epoch ?? null} offset={a.date?.offset ?? 0} />
	</div>
</section>
<p class="mt-5 max-w-[70ch] break-words">{summarize(a).join(' ')}</p>
{#if a.message.notes.length}
	<p class="mt-2 text-sm text-muted">
		{L('Text adapted:', 'Texte adapté :')}
		{a.message.notes.join(' ')}
	</p>
{/if}

<div class="mt-8"><Linked beside><Findings {a} /></Linked></div>

{#snippet head(title: string, go: () => void, label: string)}
	<div class="mb-2 flex items-baseline justify-between gap-4 border-t-2 border-heading pt-2.5">
		<h2 class="text-xl">{title}</h2>
		<button class="no-print text-sm link" aria-label="{title}, {label}" onclick={go}>
			{label}
		</button>
	</div>
{/snippet}
<div class="mt-10 grid gap-x-10 gap-y-8 @3xl:grid-cols-3">
	<section class="min-w-0">
		{@render head(L('Sender', 'Expéditeur'), () => tab.show('headers'), L('headers', 'en-têtes'))}
		<dl class="grid gap-2">
			<div>
				<dt class="text-sm text-muted">{L('Displayed', 'Affiché')}</dt>
				<dd class="break-words">
					{#if from?.name}<strong class="block">{from.name}</strong>{/if}
					{from?.address || L('No sender', 'Expéditeur absent')}
				</dd>
			</div>
			{#if a.replyTo.length}<div>
					<dt class="text-sm text-muted">{L('Replies go to', 'Les réponses vont à')}</dt>
					<dd class="break-words">{a.replyTo.map((r) => r.address).join(', ')}</dd>
				</div>{/if}
			<div>
				<dt class="text-sm text-muted">
					{L('Envelope address', "Adresse d'enveloppe")}
				</dt>
				<dd class="break-words">{a.returnPath?.address || L('missing', 'absente')}</dd>
			</div>
		</dl>
	</section>
	<section class="min-w-0">
		{@render head(
			L('Authentication', 'Authentification'),
			() => tab.jump('auth'),
			L('details', 'détails')
		)}
		<dl class="grid gap-2">
			{#each checks as c (c.name)}
				<div class="grid grid-cols-[4.5rem_minmax(0,1fr)]">
					<dt class="font-semibold">{c.name}</dt>
					<dd>
						<Result result={c.result ?? 'none'} />
						{#if c.domain}<span class="block text-sm break-words text-muted">
								{L('for', 'pour')}
								{c.domain}{c.name === 'DMARC' ? L(', displayed', ', affiché') : ''}
							</span>{/if}
					</dd>
				</div>
			{/each}
		</dl>
	</section>
	<section class="min-w-0">
		{@render head(L('Route', 'Trajet'), () => tab.jump('route'), L('details', 'détails'))}
		<dl class="grid gap-2">
			<div>
				<dt class="text-sm text-muted">{L('Handed over by', 'Remis par')}</dt>
				<dd class="break-words">
					{a.route.edge
						? (a.route.edge.rdns ?? a.route.edge.helo ?? a.route.edge.ip)
						: L('not recognised', 'non reconnu')}
					{#if a.route.edge?.ip}<span class="block code text-muted">{a.route.edge.ip}</span>{/if}
				</dd>
			</div>
			<div>
				<dt class="text-sm text-muted">{L('Servers crossed', 'Serveurs traversés')}</dt>
				<dd>
					{a.route.hops.length}{a.route.total !== null && a.route.total >= 0
						? L(` in ${formatDuration(a.route.total)}`, ` en ${formatDuration(a.route.total)}`)
						: ''}
				</dd>
			</div>
		</dl>
	</section>
</div>
