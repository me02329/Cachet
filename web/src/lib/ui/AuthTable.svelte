<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import Result from './Result.svelte';
	import ProofBelow from './ProofBelow.svelte';
	import Source from './Source.svelte';
	import { useTab, type Proof } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	const tab = useTab();
	/** Tableau s'il y a la place ; sinon chaque ligne s'empile. */
	const ROW =
		'grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1 border-b border-line px-3 py-3 @3xl:grid-cols-[1.3fr_0.8fr_1.3fr_1.2fr]';
	const PAIR = 'grid gap-x-6 border-b border-line px-3 py-2.5 @2xl:grid-cols-[13rem_minmax(0,1fr)]';
	const HOVER = 'cursor-pointer hover:bg-stripe';
	const only = (i: number | undefined) => (i === undefined ? [] : [i]);
	const auth = $derived(a.auth);
	const rows = $derived([
		{
			name: 'SPF',
			role: L('Is this server allowed to send?', 'Le serveur a-t-il le droit d’envoyer ?'),
			...(auth.spf ?? { result: 'none', domain: '', align: 'none', detail: '' })
		},
		...(auth.dkim.length
			? auth.dkim
			: [{ result: 'none', domain: '', align: 'none', detail: '' }]
		).map((d) => ({
			name: 'DKIM',
			role: L('Is the message signed and intact?', 'Le message est-il signé et intact ?'),
			...d
		}))
	]);
	const from = $derived(a.message.headers.find((h) => h.key === 'from')?.index);
	/** Champ où un résultat a été lu ; avec le From quand la ligne les compare. */
	const origin = (method: string) =>
		auth.retained.find((r) => r.methods.some((m) => m.method === method))?.header.index ??
		(method === 'spf' ? auth.receivedSpf?.header.index : undefined);
	const link = (method: string, key: string): Proof => ({
		key,
		rows: [...new Set([origin(method), from].filter((x) => x !== undefined))],
		mark: `${method}=`
	});
	const sourceName = (rows: number[]) =>
		rows.length ? a.message.headers[rows[0]!]?.name : undefined;
	const microsoft = (key: string) =>
		a.message.headers.find(
			(h) =>
				(/^x-(forefront-antispam-report|microsoft-antispam)$/.test(h.key) &&
					new RegExp(`(^|;)\\s*${key}:`).test(h.value)) ||
				h.key === `x-ms-exchange-organization-${key.toLowerCase()}`
		)?.index;
	const author = $derived(auth.server || (auth.retained.length ? 'Microsoft 365' : ''));
</script>

<p class="mb-5 max-w-3xl">
	{#if auth.computed === 'pass'}{L(
			`At least one method passes and covers the displayed domain, ${a.fromDomain}.`,
			`Au moins une méthode réussit et porte sur le domaine affiché, ${a.fromDomain}.`
		)}
	{:else if auth.computed === 'fail'}{L(
			'No method passes for the displayed domain,',
			'Aucune méthode ne réussit pour le domaine affiché,'
		)}
		<strong>
			{a.fromDomain || L('missing', 'absent')}
		</strong>.
	{:else}{L(
			'The headers contain no usable result.',
			'Les en-têtes ne contiennent aucun résultat exploitable.'
		)}{/if}
	<span class="block text-sm text-muted">
		{#if author}{L(
				`Results recorded by ${author}${auth.trust === 'unconfirmed' ? ', which may not be your server' : ''}. Read as they are, not recomputed.`,
				`Résultats notés par ${author}${auth.trust === 'unconfirmed' ? ', sans certitude que ce soit bien votre serveur' : ''}. Lus tels quels, pas recalculés.`
			)}{/if}
	</span>
</p>
<div role="table" aria-label={L('Authentication results', "Résultats d'authentification")}>
	<div role="row" class={[ROW, 'hidden text-sm text-muted @3xl:grid']}>
		<span role="columnheader">{L('Check', 'Contrôle')}</span>
		<span role="columnheader">{L('Result', 'Résultat')}</span>
		<span role="columnheader">{L('Domain checked', 'Domaine vérifié')}</span>
		<span role="columnheader">{L('Is it the From domain?', 'Est-ce celui du From ?')}</span>
	</div>
	{#each rows as r, i (i)}
		{const proof = $derived(link(r.name.toLowerCase(), `auth${i}`))}
		<div role="row" class={[ROW, HOVER]} data-item="auth{i}" data-on={tab.on(`auth${i}`)}>
			<div role="rowheader">
				<strong>{r.name}</strong>
				<span class="block text-sm text-muted">{r.role}</span>
				<Source {proof} label={sourceName(proof.rows)} />
			</div>
			<div role="cell"><Result result={r.result} /></div>
			<div role="cell">
				<span class="text-sm text-muted @3xl:sr-only">
					{L('Domain checked:', 'Domaine vérifié :')}
				</span>
				<span class="code">{r.domain || '—'}</span>{#if r.detail}<span
						class="block max-w-md text-sm text-muted"
					>
						{r.detail}
					</span>{/if}
			</div>
			<div role="cell">
				<span class="text-sm text-muted @3xl:sr-only">
					{L('Is it the From domain?', 'Est-ce celui du From ?')}
				</span>
				{#if !r.domain}<span class="text-muted">—</span>
				{:else if r.align === 'none'}<Result
						result="fail"
						label={L('No, another one', 'Non, un autre')}
					/>
				{:else}<Result
						result="pass"
						label={r.align === 'strict'
							? L('Yes, identical', 'Oui, identique')
							: L('Yes, same organisation', 'Oui, même organisation')}
					/>{/if}
			</div>
			<ProofBelow id="auth{i}" role="cell" />
		</div>
	{/each}
	<div role="row" class={[ROW, HOVER]} data-item="dmarc" data-on={tab.on('dmarc')}>
		<div role="rowheader">
			<strong>DMARC</strong>
			<span class="block text-sm text-muted">
				{L('Is the domain checked the one displayed?', 'Le domaine vérifié est-il celui affiché ?')}
			</span>
			<Source proof={link('dmarc', 'dmarc')} label={sourceName(link('dmarc', 'dmarc').rows)} />
		</div>
		<div role="cell"><Result result={auth.dmarc?.result ?? 'none'} /></div>
		<div role="cell">
			<span class="text-sm text-muted @3xl:sr-only">
				{L('Displayed domain:', 'Domaine affiché :')}
			</span>
			<span class="code">{a.fromDomain || '—'}</span>
		</div>
		<div role="cell">
			{#if auth.dmarc?.policy}{L('The domain asks to:', 'Le domaine demande :')}
				<strong>
					{{
						none: L('do nothing', 'ne rien faire'),
						quarantine: L('send to spam', 'mettre en indésirable'),
						reject: L('reject', 'refuser')
					}[auth.dmarc.policy] ?? auth.dmarc.policy}
				</strong>{/if}
		</div>
		<ProofBelow id="dmarc" role="cell" />
	</div>
	{#if auth.compauth}
		<div role="row" class={[ROW, HOVER]} data-item="compauth" data-on={tab.on('compauth')}>
			<div role="rowheader">
				<strong>compauth</strong>
				<span class="block text-sm text-muted">
					{L('Microsoft summary', 'Synthèse de Microsoft')}
				</span>
				<Source proof={{ key: 'compauth', rows: only(origin('compauth')), mark: 'compauth=' }} />
			</div>
			<div role="cell"><Result result={auth.compauth.result} /></div>
			<div role="cell">Code {auth.compauth.reason || L('missing', 'absent')}</div>
			<div role="cell"></div>
			<ProofBelow id="compauth" role="cell" />
		</div>
	{/if}
</div>

{#if a.microsoft.length}
	<h3 class="mt-9 title">{L('Microsoft 365 filtering', 'Filtrage Microsoft 365')}</h3>
	<ul class="border-t border-line">
		{#each a.microsoft as f (f.key)}
			<li class={[PAIR, HOVER]} data-item="ms-{f.key}" data-on={tab.on(`ms-${f.key}`)}>
				<strong>{f.label}</strong>
				<div class="min-w-0">
					<p
						class={{
							good: 'text-good-ink',
							neutral: '',
							warn: 'font-semibold text-mid-ink',
							bad: 'font-semibold text-crit-ink'
						}[f.tone]}
					>
						{f.meaning}
					</p>
					<p class="code text-muted">{f.key}:{f.value}</p>
					<Source proof={{ key: `ms-${f.key}`, rows: only(microsoft(f.key)), mark: `${f.key}:` }} />
				</div>
				<ProofBelow id="ms-{f.key}" />
			</li>
		{/each}
	</ul>
{/if}
{#if auth.arc.length}
	<h3 class="mt-9 title">{L('Intermediaries (ARC)', 'Intermédiaires (ARC)')}</h3>
	<ul class="border-t border-line">
		{#each auth.arc as s (s.i)}
			<li class={[PAIR, HOVER]} data-item="arc{s.i}" data-on={tab.on(`arc${s.i}`)}>
				<strong class="break-words">{s.i}. {s.domain || L('unknown', 'inconnu')}</strong>
				<div class="min-w-0">
					<p class="text-sm text-muted">{L('Observed before it', 'Constaté avant lui')}</p>
					<p class="code">
						{s.results?.methods.map((m) => `${m.method}=${m.result}`).join(', ') || '—'}
					</p>
					<Source proof={{ key: `arc${s.i}`, rows: only(s.results?.header.index), mark: '' }} />
				</div>
				<ProofBelow id="arc{s.i}" />
			</li>
		{/each}
	</ul>
{/if}
