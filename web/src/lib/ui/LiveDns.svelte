<script lang="ts">
	import { i18n, L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { checkBody, checkSignature, type BodyCheck, type KeyCheck } from '#lib/core/dkim.ts';
	import {
		discoverDmarc,
		evaluateSpf,
		ipNames,
		ipOwner,
		reverseLookup,
		type DmarcReport,
		type IpOwner,
		type IpReport,
		type SpfReport
	} from '#lib/core/dns.ts';
	import { isExternalIp } from '#lib/core/domain.ts';
	import { Radar } from '@lucide/svelte';
	import { resolver, SERVICES } from './api.ts';
	import Result from './Result.svelte';
	import { prefs } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	/** Une valeur obtenue, ou la raison de l'échec : jamais une case vide sans explication. */
	type Outcome<T> = { ok: true; value: T } | { ok: false; why: string };
	type Key = KeyCheck & { name: string; domain: string; body: BodyCheck | undefined };
	interface Live {
		service: string;
		ip: Outcome<IpReport> | null;
		owner: Outcome<IpOwner | null> | null;
		spf: Outcome<SpfReport> | null;
		dmarc: Outcome<DmarcReport> | null;
		mx: Outcome<string[]> | null;
		keys: { name: string; result: Outcome<Key> }[];
	}
	let live = $state.raw<Live | null>(null);
	let busy = $state(false);
	const id = $props.id();

	const signatures = $derived(a.auth.signatures.filter((s) => s.domain && s.selector));
	const spfDomain = $derived(
		a.returnPath?.domain || a.auth.spf?.domain || a.route.edge?.helo || ''
	);
	/** Une adresse interne n'a rien à dire dehors, et ne regarde personne. */
	const ip = $derived(a.sourceIp && isExternalIp(a.sourceIp) ? a.sourceIp : null);
	const names = $derived([
		...new Set(
			[
				a.fromDomain,
				spfDomain,
				...signatures.map((s) => `${s.selector}._domainkey.${s.domain}`),
				...(ip ? Object.values(ipNames(ip)) : [])
			].filter(Boolean)
		)
	]);
	const serviceName = $derived(
		prefs.service === 'local'
			? L('the DNS of this computer', 'le DNS de ce poste')
			: SERVICES[prefs.service].name
	);
	$effect(() => {
		// Autre message ou autre langue : les résultats affichés ne valent plus.
		void a.message;
		void i18n.locale;
		live = null;
	});

	const settle = async <T,>(work: Promise<T>): Promise<Outcome<T>> => {
		try {
			return { ok: true, value: await work };
		} catch (e) {
			return { ok: false, why: e instanceof Error ? e.message : String(e) };
		}
	};
	async function run() {
		const target = a;
		const service = serviceName;
		const resolve = resolver(prefs.service);
		busy = true;
		live = null;
		const spf = async () => {
			const r = await evaluateSpf(
				target.sourceIp!,
				spfDomain,
				target.returnPath?.address || `postmaster@${spfDomain}`,
				resolve
			);
			// La première requête a échoué : rien n'a été évalué, on montre la vraie cause.
			if (r.result === 'temperror') await resolve(spfDomain, 'TXT');
			return r;
		};
		const [ipR, owner, spfR, dmarc, mx, ...keys] = await Promise.all([
			ip ? settle(reverseLookup(ip, target.fromDomain, resolve)) : null,
			ip ? settle(ipOwner(ip, resolve)) : null,
			target.sourceIp && spfDomain ? settle(spf()) : null,
			target.fromDomain ? settle(discoverDmarc(target.fromDomain, resolve)) : null,
			target.fromDomain ? settle(resolve(target.fromDomain, 'MX')) : null,
			...signatures.map(async (s) => {
				const name = `${s.selector}._domainkey.${s.domain}`;
				const check = async (): Promise<Key> => {
					const records = await resolve(name, 'TXT');
					const record = records.find((r) => /(^|;)\s*p=/i.test(r)) ?? records[0];
					const body = await checkBody(target.message, s);
					if (record)
						return {
							name,
							domain: s.domain,
							body,
							...(await checkSignature(target.message.headers, s, record))
						};
					return {
						name,
						domain: s.domain,
						body,
						state: 'unverifiable',
						detail: L(
							'The key is no longer published. Common for an old message.',
							"La clé n'est plus publiée. Courant pour un message ancien."
						),
						bits: null
					};
				};
				return { name, result: await settle(check()) };
			})
		]);
		if (target === a) live = { service, ip: ipR, owner, spf: spfR, dmarc, mx, keys };
		busy = false;
	}
	const outcomes = $derived(
		live
			? [
					live.ip,
					live.owner,
					live.spf,
					live.dmarc,
					live.mx,
					...live.keys.map((k) => k.result)
				].filter((x) => x !== null)
			: []
	);
	const failures = $derived([...new Set(outcomes.flatMap((x) => (x.ok ? [] : [x.why])))]);
	const allFailed = $derived(outcomes.length > 0 && outcomes.every((x) => !x.ok));
</script>

{#snippet failed(why: string)}
	<p class="mt-1 text-high-ink">
		<strong>{L('Not checked.', 'Non vérifié.')}</strong>
		{why}
	</p>
{/snippet}

<h3 class="mt-9 title">{L('Check in the DNS', 'Vérifier dans le DNS')}</h3>
<p class="max-w-[72ch] text-sm text-muted">
	{L(
		`Identifies the source IP, checks the DKIM signature with the published key, and reads the current SPF and DMARC records. Only the names below are sent, to ${serviceName}. The message stays here.`,
		`Identifie l'IP source, vérifie la signature DKIM avec la clé publiée, et lit les enregistrements SPF et DMARC actuels. Seuls les noms ci-dessous partent, vers ${serviceName}. Le message reste ici.`
	)}
</p>
{#if names.length}
	<details class="mt-2 text-sm">
		<summary>{L('Names queried', 'Noms interrogés')} ({names.length})</summary>
		<ul class="mt-1 pl-4 code">
			{#each names as n (n)}<li>{n}</li>{/each}
		</ul>
		<p class="mt-1 text-muted">
			{L(
				'SPF may add those it refers to, and DMARC the parent domains. The owner of the IP address comes from Team Cymru, a public service. The owner of a domain can see that someone is asking.',
				"SPF peut y ajouter ceux auxquels il renvoie, et DMARC les domaines parents. Le propriétaire de l'adresse IP vient de Team Cymru, un service public. Le propriétaire d'un domaine peut voir qu'on l'interroge."
			)}
		</p>
	</details>
	<div class="no-print mt-4 flex flex-wrap items-end gap-3">
		<div>
			<label for="{id}-dns" class="block text-sm font-semibold">
				{L('DNS to ask', 'DNS à interroger')}
			</label>
			<select
				id="{id}-dns"
				class="mt-1 input"
				disabled={busy}
				bind:value={prefs.service}
				onchange={() => {
					prefs.save();
					live = null;
				}}
			>
				{#if prefs.server}<option value="local">
						{L('This computer', 'Ce poste')}
					</option>{/if}
				{#each Object.entries(SERVICES) as [value, s] (value)}<option {value}>
						{s.name}
					</option>{/each}
			</select>
		</div>
		<button class="btn btn-main" onclick={run} disabled={busy}>
			<Radar size={17} />
			{busy ? L('Checking…', 'Vérification…') : L('Check in the DNS', 'Vérifier dans le DNS')}
		</button>
	</div>
	{#if !prefs.server}
		<p class="no-print mt-2 text-sm text-muted">
			{L(
				'To use the DNS of your own computer, open Cachet with Cachet.exe: a web page cannot do it alone.',
				'Pour utiliser le DNS de votre poste, ouvrez Cachet avec Cachet.exe : une page web ne peut pas le faire seule.'
			)}
		</p>
	{/if}
{:else}
	<p class="mt-2">{L('No domain to check.', 'Aucun domaine à vérifier.')}</p>
{/if}

<div role="status">
	{#if live && failures.length}
		<div class="mt-4 bg-high px-4 py-3 text-high-ink" data-dns-error>
			<strong class="block">
				{allFailed
					? L('The DNS check could not be done', "Le contrôle DNS n'a pas pu être fait")
					: L(
							'Part of the DNS check could not be done',
							"Une partie du contrôle DNS n'a pas pu être faite"
						)}
			</strong>
			{#each failures as f (f)}<p>{f}</p>{/each}
			<p>
				{L(
					'The rest of the analysis does not depend on it.',
					"Le reste de l'analyse n'en dépend pas."
				)}
			</p>
		</div>
	{/if}
	{#if live && !allFailed}
		<ul class="mt-4 border-t border-line">
			<li class="border-b border-line px-3 py-3" data-source-ip>
				<h4 class="font-semibold">
					{L('Source IP', 'IP source')}
					{#if a.sourceIp}<span class="code font-normal">{a.sourceIp}</span>{/if}
				</h4>
				{#if !live.ip || !live.owner}<p class="mt-1 text-muted">
						{a.sourceIp
							? L(
									'Internal address: nothing to look up outside.',
									"Adresse interne : rien à chercher à l'extérieur."
								)
							: L('Not found in the headers.', 'Introuvable dans les en-têtes.')}
					</p>
				{:else}
					{#if live.ip.ok}
						{const found = $derived(live.ip.value)}
						{#each found.names as n (n.host)}
							<p class="mt-1">
								{L('Its name:', 'Son nom :')}
								<span class="code font-semibold">{n.host}</span>{n.confirmed
									? L(', confirmed.', ', confirmé.')
									: L(
											'. This name does not lead back to the address: do not trust it.',
											". Ce nom ne ramène pas à l'adresse : ne pas s'y fier."
										)}
							</p>
						{:else}<p class="mt-1">
								{L(
									'This address has no name, unusual for a mail server.',
									"Cette adresse n'a pas de nom, ce qui est inhabituel pour un serveur de messagerie."
								)}
							</p>{/each}
					{:else}{@render failed(live.ip.why)}{/if}
					{#if !live.owner.ok}
						{#if live.ip.ok || live.owner.why !== live.ip.why}{@render failed(live.owner.why)}{/if}
					{:else if live.owner.value}
						{const o = $derived(live.owner.value)}
						<p class="mt-1">
							{L('Operator:', 'Opérateur :')} <strong>{o.name || `AS${o.asn}`}</strong>
							<span class="text-muted">(AS{o.asn}, {o.network})</span>
						</p>
					{:else}<p class="mt-1">{L('Operator unknown.', 'Opérateur inconnu.')}</p>{/if}
					{#if live.ip.ok && a.fromDomain}
						<p class="mt-2">
							{#if live.ip.value.matches}
								<strong class="text-good-ink">
									{L(
										`This server is in the domain of the sender, ${a.fromDomain}.`,
										`Ce serveur est dans le domaine de l'expéditeur, ${a.fromDomain}.`
									)}
								</strong>
							{:else}
								<strong>
									{L(
										`This server does not carry the name of ${a.fromDomain}.`,
										`Ce serveur ne porte pas le nom de ${a.fromDomain}.`
									)}
								</strong>
								{L(
									'Common with a mail provider or a mailing platform. SPF and DKIM below say whether the domain allows it.',
									"Courant avec un fournisseur de messagerie ou une plateforme d'envoi. SPF et DKIM, dessous, disent si le domaine l'autorise."
								)}
							{/if}
						</p>
					{/if}
				{/if}
			</li>
			{#each live.keys as { name, result } (name)}
				<li class="border-b border-line px-3 py-3">
					<h4 class="flex flex-wrap items-center gap-x-2 font-semibold">
						DKIM <span class="code font-normal">{name}</span>
						{#if result.ok}<span
								class={[
									result.value.state === 'valid'
										? 'text-good-ink'
										: result.value.state === 'invalid'
											? 'text-crit-ink'
											: 'text-muted'
								]}
							>
								{{
									valid: L('Valid signature', 'Signature valide'),
									invalid: L('Invalid signature', 'Signature invalide'),
									unverifiable: L('Signature cannot be checked', 'Signature non vérifiable')
								}[result.value.state]}
							</span>{/if}
					</h4>
					{#if result.ok}
						<p class="mt-1">
							{result.value.detail}{result.value.bits
								? L(
										` ${result.value.bits}-bit RSA key${result.value.bits < 2048 ? ', too short (2048 recommended)' : ''}.`,
										` Clé RSA de ${result.value.bits} bits${result.value.bits < 2048 ? ', trop courte (2048 conseillés)' : ''}.`
									)
								: ''}
						</p>
						{#if result.value.state === 'valid' && result.value.body?.state === 'ok'}<p
								class="mt-1"
							>
								<strong>{L('Headers and body checked:', 'En-têtes et corps vérifiés :')}</strong>
								{L(
									`the message really comes from ${result.value.domain} and was not modified.`,
									`le message vient bien de ${result.value.domain} et n'a pas été modifié.`
								)}
							</p>{:else if result.value.state === 'invalid' && !a.message.exact}<p class="mt-1">
								{L(
									'Copy and paste often alters the headers: open the .eml file to be sure.',
									'Un copier-coller altère souvent les en-têtes : ouvrir le fichier .eml pour en être sûr.'
								)}
							</p>{/if}
					{:else}{@render failed(result.why)}{/if}
				</li>
			{/each}
			<li class="border-b border-line px-3 py-3">
				<h4 class="flex items-center gap-2 font-semibold">
					SPF {#if live.spf?.ok}<Result result={live.spf.value.result} />{/if}
				</h4>
				{#if !live.spf}<p class="mt-1 text-muted">
						{L(
							'The source IP address or the envelope domain is missing.',
							"Il manque l'adresse IP source ou le domaine d'enveloppe."
						)}
					</p>
				{:else if !live.spf.ok}{@render failed(live.spf.why)}
				{:else}
					{const spf = $derived(live.spf.value)}
					<p class="mt-1">{a.sourceIp} {L('for', 'pour')} {spfDomain}. {spf.detail}</p>
					{#if spf.record}<p class="mt-2 code">{spf.record}</p>{/if}
					<p class="mt-2 text-sm text-muted">
						{L(
							'State of the record today: it may have changed since the message was received.',
							"État de l'enregistrement aujourd'hui : il a pu changer depuis la réception."
						)}
					</p>
					{#if spf.steps.length}<details class="mt-1 text-sm">
							<summary>{L('Rules examined', 'Règles parcourues')} ({spf.steps.length})</summary>
							<ul class="mt-1 code">
								{#each spf.steps as s, i (i)}<li class={s.matched ? 'font-bold' : ''}>
										{'· '.repeat(s.depth)}{s.term}{s.matched
											? L(' ← matches', ' ← correspond')
											: ''}
									</li>{/each}
							</ul>
						</details>{/if}
				{/if}
			</li>
			{#if live.dmarc}<li class="border-b border-line px-3 py-3">
					<h4 class="font-semibold">DMARC</h4>
					{#if !live.dmarc.ok}{@render failed(live.dmarc.why)}
					{:else if live.dmarc.value.record}
						<p class="mt-1">
							{L(`Policy for ${a.fromDomain}:`, `Politique pour ${a.fromDomain} :`)}
							<strong>{live.dmarc.value.policy}</strong>{live.dmarc.value.tags.t?.toLowerCase() ===
							'y'
								? L(', in test mode', ', en test')
								: ''}. {L('Published by', 'Publiée par')}
							{live.dmarc.value.foundAt}.
						</p>
						<p class="mt-2 code">{live.dmarc.value.record}</p>
					{:else}<p class="mt-1">
							{L(
								`No record: ${a.fromDomain} does not protect its name against spoofing.`,
								`Aucun enregistrement : ${a.fromDomain} ne protège pas son nom contre l'usurpation.`
							)}
						</p>{/if}
				</li>{/if}
			{#if live.mx}<li class="border-b border-line px-3 py-3">
					<h4 class="font-semibold">{L('Receives mail', 'Reçoit du courrier')}</h4>
					{#if !live.mx.ok}{@render failed(live.mx.why)}
					{:else}<p class="mt-1">
							{live.mx.value.length
								? L(
										`Yes, ${a.fromDomain} publishes mail servers.`,
										`Oui, ${a.fromDomain} publie des serveurs de messagerie.`
									)
								: L(
										`${a.fromDomain} publishes no mail server: it probably receives no mail, which is abnormal for a sender.`,
										`${a.fromDomain} ne publie aucun serveur de messagerie : il ne reçoit sans doute pas de courrier, ce qui est anormal pour un expéditeur.`
									)}
						</p>{/if}
				</li>{/if}
		</ul>
		<p class="mt-2 text-sm text-muted">{L('Answers from', 'Réponses de')} {live.service}.</p>
	{/if}
</div>
