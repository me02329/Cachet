<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import Result from './Result.svelte';
	import SourceLink from './SourceLink.svelte';

	let { a }: { a: Analysis } = $props();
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
	const src = (method: string) =>
		[origin(method), from].filter((x) => x !== undefined).join(',') || undefined;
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
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="overflow-x-auto"
	tabindex="0"
	role="region"
	aria-label={L('Authentication results', "Résultats d'authentification")}
>
	<table class="grid-table min-w-[36rem]">
		<thead>
			<tr>
				<th>{L('Check', 'Contrôle')}</th><th>{L('Result', 'Résultat')}</th><th>
					{L('Domain checked', 'Domaine vérifié')}
				</th><th>{L('Is it the From domain?', 'Est-ce celui du From ?')}</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as r, i (i)}
				{const at = $derived(origin(r.name.toLowerCase()))}
				<tr data-src={src(r.name.toLowerCase())} data-mark="{r.name.toLowerCase()}=">
					<th scope="row">
						{r.name}<span class="block text-sm font-normal text-muted">{r.role}</span>
						{#if at !== undefined}<span class="no-print text-sm font-normal">
								<SourceLink index={at} />
							</span>{/if}
					</th>
					<td><Result result={r.result} /></td>
					<td>
						<span class="code">{r.domain || '—'}</span>{#if r.detail}<span
								class="block max-w-md text-sm text-muted"
							>
								{r.detail}
							</span>{/if}
					</td>
					<td>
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
					</td>
				</tr>
			{/each}
			<tr data-src={src('dmarc')} data-mark="dmarc=">
				<th scope="row">
					DMARC<span class="block text-sm font-normal text-muted">
						{L(
							'Is the domain checked the one displayed?',
							'Le domaine vérifié est-il celui affiché ?'
						)}
					</span>
				</th>
				<td><Result result={auth.dmarc?.result ?? 'none'} /></td>
				<td><span class="code">{a.fromDomain || '—'}</span></td>
				<td>
					{#if auth.dmarc?.policy}{L('The domain asks to:', 'Le domaine demande :')}
						<strong>
							{{
								none: L('do nothing', 'ne rien faire'),
								quarantine: L('send to spam', 'mettre en indésirable'),
								reject: L('reject', 'refuser')
							}[auth.dmarc.policy] ?? auth.dmarc.policy}
						</strong>{/if}
				</td>
			</tr>
			{#if auth.compauth}
				<tr data-src={origin('compauth')} data-mark="compauth=">
					<th scope="row">
						compauth<span class="block text-sm font-normal text-muted">
							{L('Microsoft summary', 'Synthèse de Microsoft')}
						</span>
					</th><td><Result result={auth.compauth.result} /></td><td colspan="2">
						Code {auth.compauth.reason || L('missing', 'absent')}
					</td>
				</tr>
			{/if}
		</tbody>
	</table>
</div>

{#if a.microsoft.length}
	<h2 class="mt-9 title">{L('Microsoft 365 filtering', 'Filtrage Microsoft 365')}</h2>
	<table class="grid-table">
		<tbody>
			{#each a.microsoft as f (f.key)}
				<tr data-src={microsoft(f.key)} data-mark="{f.key}:">
					<th scope="row" class="w-44">{f.label}</th>
					<td
						class={{
							good: 'text-good-ink',
							neutral: '',
							warn: 'font-semibold text-mid-ink',
							bad: 'font-semibold text-crit-ink'
						}[f.tone]}
					>
						{f.meaning}<span class="block code font-normal text-muted">{f.key}:{f.value}</span>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
{#if auth.arc.length}
	<h2 class="mt-9 title">{L('Intermediaries (ARC)', 'Intermédiaires (ARC)')}</h2>
	<table class="grid-table">
		<thead>
			<tr>
				<th>{L('Sealer', 'Scelleur')}</th><th>{L('Observed before it', 'Constaté avant lui')}</th>
			</tr>
		</thead>
		<tbody>
			{#each auth.arc as s (s.i)}
				<tr data-src={s.results?.header.index}>
					<th scope="row">{s.i}. {s.domain || L('unknown', 'inconnu')}</th><td class="code">
						{s.results?.methods.map((m) => `${m.method}=${m.result}`).join(', ') || '—'}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
