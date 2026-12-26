<script lang="ts">
	import { i18n, L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { checkBody, checkSignature, type BodyCheck, type KeyCheck } from '#lib/core/dkim.ts';
	import { discoverDmarc, evaluateSpf, type DmarcReport, type SpfReport } from '#lib/core/dns.ts';
	import { alignment } from '#lib/core/domain.ts';
	import { Radar } from '@lucide/svelte';
	import { resolveDns } from './api';
	import Result from './Result.svelte';
	import { session } from './session.svelte.ts';

	let { a }: { a: Analysis } = $props();
	interface Live {
		spf: SpfReport | null;
		dmarc: DmarcReport | null;
		keys: (KeyCheck & { name: string })[];
		mx: string[] | null;
	}
	let live = $state.raw<Live | null>(null);
	let busy = $state(false);
	let error = $state('');
	let bodies = $state.raw<BodyCheck[]>([]);

	const signatures = $derived(a.auth.signatures.filter((s) => s.domain));
	const spfDomain = $derived(
		a.returnPath?.domain || a.auth.spf?.domain || a.route.edge?.helo || ''
	);
	const names = $derived([
		...new Set(
			[
				a.fromDomain,
				spfDomain,
				...signatures.map((s) => `${s.selector}._domainkey.${s.domain}`)
			].filter(Boolean)
		)
	]);

	$effect(() => {
		const message = a.message;
		const list = signatures;
		// Les résultats portent des phrases : on les refait dans la langue choisie.
		void i18n.locale;
		live = null;
		error = '';
		bodies = [];
		let stale = false;
		void Promise.all(list.map((s) => checkBody(message, s))).then((r) => {
			if (!stale) bodies = r;
		});
		return () => (stale = true);
	});

	async function run() {
		const target = a;
		busy = true;
		error = '';
		try {
			const [spf, dmarc, mx, keys] = await Promise.all([
				target.sourceIp && spfDomain
					? evaluateSpf(
							target.sourceIp,
							spfDomain,
							target.returnPath?.address || `postmaster@${spfDomain}`,
							resolveDns
						)
					: null,
				target.fromDomain ? discoverDmarc(target.fromDomain, resolveDns) : null,
				target.fromDomain ? resolveDns(target.fromDomain, 'MX') : null,
				Promise.all(
					signatures.map(async (s) => {
						const name = `${s.selector}._domainkey.${s.domain}`;
						const [record] = await resolveDns(name, 'TXT');
						return record
							? { name, ...(await checkSignature(target.message.headers, s, record)) }
							: {
									name,
									state: 'unverifiable' as const,
									detail: L(
										'The key is no longer published. Common for an old message.',
										"La clé n'est plus publiée. Courant pour un message ancien."
									),
									bits: null
								};
					})
				)
			]);
			if (target === a) live = { spf, dmarc, mx, keys };
		} catch {
			error = L(
				'DNS does not answer. Check the connection and that Cachet is running, then try again.',
				'Le DNS ne répond pas. Vérifier la connexion et que Cachet est lancé, puis réessayer.'
			);
		} finally {
			busy = false;
		}
	}
	const at = (key: string) => a.message.headers.find((h) => h.key === key)?.index;
	const publishedAlign = $derived(
		live?.dmarc?.tags.aspf?.toLowerCase() === 's' || live?.dmarc?.tags.adkim?.toLowerCase() === 's'
	);
</script>

{#if signatures.length}
	<h2 class="title">{L('Body integrity', 'Intégrité du corps')}</h2>
	<ul class="mb-5 grid gap-2">
		{#each signatures as s, i (i)}
			{const b = $derived(bodies[i])}
			<li class="border-b border-line px-3 py-2" data-src={s.header.index} data-mark="bh=">
				<p class="flex flex-wrap items-center gap-2">
					<span class="code">{s.domain}</span>
					{#if b?.state === 'ok'}<span class="font-semibold text-good-ink">
							{L('Body intact', 'Corps intact')}{b.partial
								? L(' over the signed part', ' sur la partie signée')
								: ''}
						</span>
					{:else if b?.state === 'different'}<span class="font-semibold text-crit-ink">
							{L('Body modified', 'Corps modifié')}
						</span>
					{:else}<span class="text-sm text-muted">
							{L('Cannot be checked', 'Non vérifiable')}
						</span>{/if}
				</p>
				<p class="mt-1 text-muted">
					{#if b?.state === 'unverifiable'}{b.reason}
					{:else if b?.state === 'ok'}{L(
							'The hash recomputed on this computer matches the signature. This does not yet prove that the signature is genuine.',
							"L'empreinte recalculée sur ce poste est celle de la signature. Cela ne prouve pas encore que la signature est vraie."
						)}
					{:else if b}{L(
							'The content changed after signing: banner added, mailing list or tampering.',
							'Le contenu a changé après la signature : bandeau ajouté, liste de diffusion ou altération.'
						)}{/if}
				</p>
			</li>
		{/each}
	</ul>
{/if}

<h2 class="title">{L('Live DNS check', 'Contrôle DNS en direct')}</h2>
<p class="text-sm text-muted">
	{L(
		'Asks the DNS of this computer for the current state of the records, which may have changed since reception. The owner of a domain can see these queries.',
		"Interroge le DNS de ce poste sur l'état actuel des enregistrements, qui a pu changer depuis la réception. Le propriétaire d'un domaine peut voir ces requêtes."
	)}
</p>
{#if names.length}
	<details class="mt-2 text-sm">
		<summary>{L('Names queried', 'Noms interrogés')}</summary>
		<ul class="mt-1 pl-4 code">
			{#each names as n (n)}<li>{n}</li>{/each}
		</ul>
	</details>
{/if}
<button
	class="no-print mt-3 btn btn-main"
	onclick={run}
	disabled={busy || !session.app || !names.length}
>
	<Radar size={17} />
	{busy ? 'Interrogation…' : L('Query DNS', 'Interroger le DNS')}
</button>
{#if !session.app}<p class="mt-2 text-sm text-muted">
		{L(
			'Available when the Cachet application is running.',
			"Disponible quand l'application Cachet est lancée."
		)}
	</p>{/if}
{#if error}<p role="alert" class="mt-3 font-medium text-crit-ink">
		{error}
	</p>{/if}

{#if live}
	<div class="mt-4 grid gap-3 lg:grid-cols-2" role="status">
		<section class="border-t border-line px-3 py-3" data-src={at('return-path')}>
			<h3 class="flex items-center gap-2 font-semibold">
				SPF {#if live.spf}<Result result={live.spf.result} />{/if}
			</h3>
			{#if live.spf}
				<p class="mt-1">{a.sourceIp} {L('for', 'pour')} {spfDomain}. {live.spf.detail}</p>
				{#if live.spf.record}<p class="mt-2 code">{live.spf.record}</p>{/if}
				<p class="mt-2 text-muted">
					{L(
						`${live.spf.lookups} lookup${live.spf.lookups > 1 ? 's' : ''} out of 10 allowed.`,
						`${live.spf.lookups} requête${live.spf.lookups > 1 ? 's' : ''} sur 10 autorisées.`
					)}
				</p>
				<details class="mt-1">
					<summary>{L('Rules examined', 'Règles parcourues')} ({live.spf.steps.length})</summary>
					<ul class="mt-1 max-h-64 overflow-auto code">
						{#each live.spf.steps as s, i (i)}<li class={s.matched ? 'font-bold' : ''}>
								{'· '.repeat(s.depth)}{s.term}{s.matched ? L(' ← matches', ' ← correspond') : ''}
							</li>{/each}
					</ul>
				</details>
			{:else}<p class="mt-1 text-muted">
					{L(
						'The source IP address or the envelope domain is missing.',
						"Il manque l'adresse IP source ou le domaine d'enveloppe."
					)}
				</p>{/if}
		</section>
		<section class="border-t border-line px-3 py-3" data-src={at('from')}>
			<h3 class="font-semibold">DMARC</h3>
			{#if live.dmarc?.record}
				<p class="mt-1">
					{L(`Policy that applies to ${a.fromDomain}:`, `Politique applicable à ${a.fromDomain} :`)}
					<strong>{live.dmarc.policy}</strong>{live.dmarc.tags.t?.toLowerCase() === 'y'
						? L(', in test mode', ', en test')
						: ''}. {L('Published by', 'Publiée par')}
					{live.dmarc.foundAt}.
				</p>
				<p class="mt-2 code">{live.dmarc.record}</p>
				<p class="mt-2 text-muted">
					{L('Organisational domain:', 'Domaine organisationnel :')}
					{live.dmarc.organizational}.
				</p>
				{#if publishedAlign}<p class="mt-1">
						{alignment(spfDomain, a.fromDomain) === 'strict'
							? L(
									'Strict alignment required: the envelope is identical to From.',
									'Alignement strict exigé : enveloppe identique au From.'
								)
							: L(
									'Strict alignment required: the envelope differs from From.',
									'Alignement strict exigé : enveloppe différente du From.'
								)}
					</p>{/if}
			{:else}<p class="mt-1">
					{L(
						`No record: ${a.fromDomain} does not protect its name against spoofing.`,
						`Aucun enregistrement : ${a.fromDomain} ne protège pas son nom contre l'usurpation.`
					)}
				</p>{/if}
			{#if live.mx && a.fromDomain}<p class="mt-2">
					{live.mx.length
						? L(
								`Receives mail (${live.mx.length} MX server${live.mx.length > 1 ? 's' : ''}).`,
								`Reçoit du courrier (${live.mx.length} serveur${live.mx.length > 1 ? 's' : ''} MX).`
							)
						: L(
								'No MX server: this domain probably receives no mail, which is abnormal for a sender.',
								'Aucun serveur MX : ce domaine ne reçoit sans doute pas de courrier, ce qui est anormal pour un expéditeur.'
							)}
				</p>{/if}
		</section>
		{#each live.keys as k, i (i)}
			<section
				class="border-t border-line px-3 py-3 lg:col-span-2"
				data-src={signatures[i]?.header.index}
				data-mark="s="
			>
				<h3 class="flex flex-wrap items-center gap-2 font-semibold">
					DKIM <span class="code font-normal">{k.name}</span>
					<span
						class={[
							'font-semibold',
							k.state === 'valid'
								? 'text-good-ink'
								: k.state === 'invalid'
									? 'text-crit-ink'
									: 'text-muted'
						]}
					>
						{{
							valid: L('Valid signature', 'Signature valide'),
							invalid: L('Invalid signature', 'Signature invalide'),
							unverifiable: L('Signature cannot be checked', 'Signature non vérifiable')
						}[k.state]}
					</span>
				</h3>
				<p class="mt-1">
					{k.detail}{k.bits
						? L(
								` ${k.bits}-bit RSA key${k.bits < 2048 ? ', too short (2048 recommended)' : ''}.`,
								` Clé RSA de ${k.bits} bits${k.bits < 2048 ? ', trop courte (2048 conseillés)' : ''}.`
							)
						: ''}
				</p>
				{#if k.state === 'valid' && bodies[i]?.state === 'ok'}<p class="mt-1">
						<strong>
							{L(
								'Headers and body checked on this computer:',
								'En-têtes et corps vérifiés sur ce poste :'
							)}
						</strong>
						{L(
							`the message really comes from ${signatures[i]?.domain} and was not modified.`,
							`le message vient bien de ${signatures[i]?.domain} et n'a pas été modifié.`
						)}
					</p>{/if}
			</section>
		{/each}
	</div>
{/if}
