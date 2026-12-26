<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { alignment } from '#lib/core/domain.ts';
	import Result from '#lib/ui/Result.svelte';
	import { ArrowDown, ArrowRight } from '@lucide/svelte';

	let from = $state('example.com');
	let spf = $state('pass');
	let spfDomain = $state('mail.example.com');
	let dkim = $state('pass');
	let dkimDomain = $state('platform.com');
	let policy = $state('reject');
	const spfOk = $derived(spf === 'pass' && alignment(spfDomain.trim(), from.trim()) !== 'none');
	const dkimOk = $derived(dkim === 'pass' && alignment(dkimDomain.trim(), from.trim()) !== 'none');
	const ok = $derived(spfOk || dkimOk);
	const outcome = $derived(
		ok
			? L(
					'The message is delivered normally, subject to other filters.',
					'Le message est remis normalement, sous réserve des autres filtres.'
				)
			: {
					none: L(
						'The message is delivered: the domain only observes.',
						'Le message est remis : le domaine se contente d’observer.'
					),
					quarantine: L(
						'The message goes to the spam folder.',
						'Le message va dans les indésirables.'
					),
					reject: L(
						'The server is asked to reject the message.',
						'Le serveur est invité à refuser le message.'
					)
				}[policy]
	);

	const checks = $derived([
		{
			name: 'SPF',
			question: L('Is this server allowed to send?', 'Ce serveur a-t-il le droit d’envoyer ?'),
			reads: L('Envelope domain', "Domaine de l'enveloppe"),
			dns: 'example.com  TXT  "v=spf1 ip4:192.0.2.0/24 -all"',
			breaks: L('Forwarding: the IP address changes.', 'Un transfert : l’adresse IP change.')
		},
		{
			name: 'DKIM',
			question: L('Is the message intact and signed?', 'Le message est-il intact et signé ?'),
			reads: L('d= domain of the signature', 'Domaine d= de la signature'),
			dns: 's1._domainkey.example.com  TXT  "v=DKIM1; p=MIIB…"',
			breaks: L(
				'A modification: banner, mailing list.',
				'Une modification : bandeau, liste de diffusion.'
			)
		},
		{
			name: 'DMARC',
			question: L(
				'Is the domain checked the one displayed?',
				'Le domaine vérifié est-il celui affiché ?'
			),
			reads: L('From domain', 'Domaine du From'),
			dns: '_dmarc.example.com  TXT  "v=DMARC1; p=reject"',
			breaks: L(
				'A lookalike: the fraudster authenticates their own domain.',
				'Un sosie : le fraudeur authentifie son propre domaine.'
			)
		}
	]);
	const route = $derived([
		[
			L("Author's computer", 'Poste de l’auteur'),
			L('writes From, To, Subject, Date', 'écrit From, To, Subject, Date')
		],
		[
			L('Sending server', 'Serveur d’envoi'),
			L('signs with DKIM, adds a Received', 'signe en DKIM, ajoute un Received')
		],
		[
			L('Your gateway', 'Votre passerelle'),
			L('checks, writes Authentication-Results', 'vérifie, écrit Authentication-Results')
		],
		[
			L('Your mailbox', 'Votre boîte'),
			L('adds the last Received, at the top', 'ajoute le dernier Received, en haut')
		]
	]);
	const uid = $props.id();
</script>

<svelte:head><title>{L('Learn · Cachet', 'Comprendre · Cachet')}</title></svelte:head>
<h1 class="text-2xl font-semibold">
	{L('Understanding authentication', "Comprendre l'authentification")}
</h1>
<p class="mt-1 mb-5 max-w-2xl text-muted">
	{L(
		'Three checks, one question each, and one shared limit: none of them judges the honesty of the sender.',
		"Trois contrôles, une question chacun, et une limite commune : aucun ne juge l'honnêteté de l'expéditeur."
	)}
</p>

<div class="grid grid-cols-[minmax(0,1fr)] gap-10">
	<section class="border-t border-line pt-6">
		<h2 class="title mb-3">
			{L('Two senders for one message', 'Deux expéditeurs pour un même message')}
		</h2>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="overflow-x-auto"
			tabindex="0"
			role="region"
			aria-label={L('Envelope and message diagram', 'Schéma enveloppe et message')}
		>
			<svg
				viewBox="0 0 760 210"
				width="760"
				height="210"
				role="img"
				aria-label={L(
					'The envelope carries MAIL FROM, checked by SPF. The letter carries From, seen by the reader. DMARC compares the two.',
					"L'enveloppe porte MAIL FROM, vérifié par SPF. La lettre porte From, vu par le lecteur. DMARC compare les deux."
				)}
				class="mx-auto block"
			>
				<path
					d="M20 50h300v130H20z"
					fill="var(--sunken)"
					stroke="var(--ink)"
					stroke-width="1.5"
				/><path d="M20 50l150 72 150-72" fill="none" stroke="var(--ink)" stroke-width="1.5" />
				<text x="170" y="32" text-anchor="middle" font-size="14" font-weight="700">
					{L('Envelope (transport)', 'Enveloppe (transport)')}
				</text>
				<text x="170" y="150" text-anchor="middle" font-size="13" font-family="var(--font-mono)">
					MAIL FROM: bounce@sender.com
				</text>
				<text x="170" y="170" text-anchor="middle" font-size="12" class="soft">
					{L('read by SPF, invisible to you', 'lu par SPF, invisible pour vous')}
				</text>
				<rect
					x="440"
					y="50"
					width="300"
					height="130"
					rx="6"
					fill="var(--page)"
					stroke="var(--ink)"
					stroke-width="1.5"
				/>
				<text x="590" y="32" text-anchor="middle" font-size="14" font-weight="700">
					{L('Message (display)', 'Message (affichage)')}
				</text>
				<text x="590" y="100" text-anchor="middle" font-size="13" font-family="var(--font-mono)">
					{L('From: Bank <info@bank.com>', 'From: Banque <info@bank.com>')}
				</text>
				<text x="590" y="122" text-anchor="middle" font-size="12" class="soft">
					{L('what you read, written freely', 'ce que vous lisez, écrit librement')}
				</text>
				<path d="M330 115h100" stroke="var(--link)" stroke-width="2" stroke-dasharray="6 4" /><text
					x="380"
					y="103"
					text-anchor="middle"
					font-size="13"
					font-weight="700"
				>
					DMARC
				</text><text x="380" y="136" text-anchor="middle" font-size="12" class="soft">
					{L('compares', 'compare')}
				</text>
			</svg>
		</div>
	</section>

	<section class="border-t border-line pt-6">
		<h2 class="title mb-3">{L('The three checks', 'Les trois contrôles')}</h2>
		<div class="grid gap-x-12 gap-y-8 md:grid-cols-3">
			{#each checks as c (c.name)}
				<div class="min-w-0">
					<h3 class="font-bold">{c.name}</h3>
					<p class="mt-1 font-medium">{c.question}</p>
					<dl class="mt-3 grid gap-2 text-sm">
						<div>
							<dt class="text-muted">{L('Looks at', 'Regarde')}</dt>
							<dd>{c.reads}</dd>
						</div>
						<div>
							<dt class="text-muted">{L('DNS record', 'Enregistrement DNS')}</dt>
							<dd class="code">{c.dns}</dd>
						</div>
						<div>
							<dt class="text-muted">{L('Defeated by', 'Mis en défaut par')}</dt>
							<dd>{c.breaks}</dd>
						</div>
					</dl>
				</div>
			{/each}
		</div>
	</section>

	<section class="border-t border-line pt-6">
		<h2 class="title">{L('Simulate a DMARC decision', 'Simuler une décision DMARC')}</h2>
		<p class="mb-4 text-sm text-muted">
			{L(
				'One method that passes and is aligned is enough. Relaxed alignment, the most common.',
				"Il suffit d'une méthode réussie et alignée. Alignement souple, le plus courant."
			)}
		</p>
		<div class="grid gap-4 md:grid-cols-3">
			<div>
				<label for="{uid}-f" class="text-sm font-semibold">
					{L('From domain', 'Domaine du From')}
				</label><input id="{uid}-f" class="mt-1 input" bind:value={from} />
			</div>
			{#each [['SPF', spfOk], ['DKIM', dkimOk]] as [name, good] (name)}
				<fieldset class="min-w-0">
					<legend class="text-sm font-semibold">{name}</legend>
					<div class="mt-1 flex gap-2">
						{#if name === 'SPF'}
							<select
								aria-label={L('SPF result', 'Résultat SPF')}
								class="input w-auto"
								bind:value={spf}
							>
								<option>pass</option><option>fail</option>
							</select><input
								aria-label={L('SPF domain', 'Domaine SPF')}
								class="input min-w-0"
								bind:value={spfDomain}
							/>
						{:else}
							<select
								aria-label={L('DKIM result', 'Résultat DKIM')}
								class="input w-auto"
								bind:value={dkim}
							>
								<option>pass</option><option>fail</option>
							</select><input
								aria-label={L('DKIM domain', 'Domaine DKIM')}
								class="input min-w-0"
								bind:value={dkimDomain}
							/>
						{/if}
					</div>
					<p class="mt-1 text-sm">
						{good
							? L('Passes and aligned', 'Réussi et aligné')
							: L('Does not count for DMARC', 'Ne compte pas pour DMARC')}
					</p>
				</fieldset>
			{/each}
			<div>
				<label for="{uid}-p" class="text-sm font-semibold">
					{L('Published policy', 'Politique publiée')}
				</label><select id="{uid}-p" class="mt-1 input" bind:value={policy}>
					<option value="none">{L('none, observe', 'none, observer')}</option><option
						value="quarantine"
					>
						{L('quarantine, spam folder', 'quarantine, indésirables')}
					</option><option value="reject">{L('reject, refuse', 'reject, refuser')}</option>
				</select>
			</div>
		</div>
		<p class="mt-4 flex flex-wrap items-center gap-3 bg-sunken p-3" role="status">
			<strong>DMARC</strong>
			<Result result={ok ? 'pass' : 'fail'} />
			{outcome}
		</p>
	</section>

	<section class="border-t border-line pt-6">
		<h2 class="title mb-3">{L('Who writes what along the way', 'Qui écrit quoi en chemin')}</h2>
		<ol class="grid items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
			{#each route as [who, what], i (who)}
				{#if i}<li aria-hidden="true" class="grid place-items-center text-muted">
						<ArrowRight class="hidden md:block" /><ArrowDown class="md:hidden" />
					</li>{/if}
				<li class={['p-3', i < 2 ? 'bg-mid' : 'bg-good']}>
					<strong class="block">{who}</strong><span class="text-sm">{what}</span>
				</li>
			{/each}
		</ol>
		<p class="mt-3 text-sm">
			{L(
				'In yellow, the sender writes whatever they want, including fake Received fields and fake results. In green, your infrastructure observes. Each server adds its lines above the previous ones: the border between the two zones is the first thing to locate.',
				"En jaune, l'émetteur écrit ce qu'il veut, y compris de faux Received et de faux résultats. En vert, votre infrastructure constate. Chaque serveur ajoute ses lignes au-dessus des précédentes : la frontière entre les deux zones est la première chose à repérer."
			)}
		</p>
	</section>

	<section class="border-t border-line pt-6">
		<h2 class="title mb-3">{L('How to read headers', 'Méthode de lecture')}</h2>
		<ol class="grid list-decimal gap-2 pl-5">
			<li>
				{L(
					'Locate the entry into your infrastructure: the Received where your server names an outside machine.',
					"Repérer l'entrée dans votre infrastructure : le Received où votre serveur nomme une machine extérieure."
				)}
			</li>
			<li>
				{L(
					'Read the Authentication-Results written by that server, and no other.',
					"Lire l'Authentication-Results écrit par ce serveur, et aucun autre."
				)}
			</li>
			<li>
				{L(
					'Compare the authenticated domain with the From domain, then read the latter letter by letter.',
					'Comparer le domaine authentifié avec celui du From, puis lire ce dernier lettre par lettre.'
				)}
			</li>
			<li>{L('Look at where a reply would go.', 'Regarder où partirait une réponse.')}</li>
			<li>
				{L(
					'Check that dates and server names are consistent.',
					'Contrôler la cohérence des dates et des noms de serveurs.'
				)}
			</li>
			<li>
				{L(
					'When asked for money, codes or data, call a number you already know, even if everything looks fine.',
					"Devant une demande d'argent, de codes ou de données, appeler un numéro déjà connu, même si tout est au vert."
				)}
			</li>
		</ol>
	</section>
</div>
