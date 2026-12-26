<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { alignment } from '#lib/core/domain.ts';
	import {
		ArrowDown,
		ArrowRight,
		Fingerprint,
		Inbox,
		Laptop,
		Link2,
		ListChecks,
		Server,
		ShieldCheck,
		TriangleAlert
	} from '@lucide/svelte';
	import Result from './Result.svelte';
	import { useTab } from './workspace.svelte.ts';

	const sim = useTab().dmarc;
	const uid = $props.id();
	const spfOk = $derived(
		sim.spf === 'pass' && alignment(sim.spfDomain.trim(), sim.from.trim()) !== 'none'
	);
	const dkimOk = $derived(
		sim.dkim === 'pass' && alignment(sim.dkimDomain.trim(), sim.from.trim()) !== 'none'
	);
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
				}[sim.policy]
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
	const CHECK_ICONS = [ListChecks, Fingerprint, Link2];
	const stops = $derived([
		[Laptop, L("Author's computer", 'Poste de l’auteur'), ['From', 'To', 'Subject', 'Date']],
		[Server, L('Sending server', 'Serveur d’envoi'), ['DKIM-Signature', 'Received']],
		[ShieldCheck, L('Your gateway', 'Votre passerelle'), ['Authentication-Results', 'Received']],
		[Inbox, L('Your mailbox', 'Votre boîte'), ['Received']]
	] as const);
</script>

<div class="grid grid-cols-[minmax(0,1fr)] gap-12">
	<section>
		<h3 class="title">{L('An email has two senders', 'Un courriel a deux expéditeurs')}</h3>
		<p class="mb-4 max-w-[68ch]">
			{L(
				'Like a letter: one name on the envelope, read by the post office, and another at the bottom of the page, read by you. Nothing forces them to match. DMARC is what compares them.',
				"Comme une lettre : un nom sur l'enveloppe, lu par la poste, et un autre au bas de la page, lu par vous. Rien ne les oblige à être les mêmes. C'est DMARC qui les compare."
			)}
		</p>
		<div class="grid items-center gap-3 @3xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
			<div class="relative overflow-hidden rounded-lg bg-mid pt-24 pb-5 text-center">
				<svg
					viewBox="0 0 400 90"
					preserveAspectRatio="none"
					class="absolute inset-x-0 top-0 h-20 w-full"
					aria-hidden="true"
				>
					<path d="M0 0H400L200 86Z" fill="var(--mid-ink)" opacity=".22" />
					<path d="M0 0L200 86L400 0" fill="none" stroke="var(--mid-ink)" stroke-width="2" />
				</svg>
				<p class="text-sm font-semibold text-mid-ink">{L('The envelope', "L'enveloppe")}</p>
				<p class="code font-semibold">MAIL FROM: bounce@sender.com</p>
				<p class="mt-1 text-sm">
					{L('read by SPF, hidden from you', 'lue par SPF, cachée pour vous')}
				</p>
			</div>
			<div class="flex flex-col items-center gap-1 text-link">
				<span
					class="rounded-full bg-accent px-4 py-1.5 font-display text-xl font-semibold text-accent-contrast"
				>
					DMARC
				</span>
				<span class="text-sm">{L('same domain?', 'même domaine ?')}</span>
			</div>
			<div class="rounded-lg border-t-[10px] border-accent bg-raised px-4 pt-10 pb-5 text-center">
				<p class="text-sm font-semibold text-link">{L('The letter', 'La lettre')}</p>
				<p class="code font-semibold">
					{L('From: Bank <info@bank.com>', 'From: Banque <info@bank.com>')}
				</p>
				<p class="mt-1 text-sm">
					{L('what you read, written freely', 'ce que vous lisez, écrit librement')}
				</p>
			</div>
		</div>
	</section>

	<section>
		<h3 class="title">{L('Who writes what along the way', 'Qui écrit quoi en chemin')}</h3>
		<ol class="grid items-stretch gap-2 @3xl:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
			{#each stops as [Icon, who, fields], i (who)}
				{#if i}<li aria-hidden="true" class="grid place-items-center text-accent">
						<ArrowRight class="hidden @3xl:block" /><ArrowDown class="@3xl:hidden" />
					</li>{/if}
				<li class={['rounded-lg p-4 text-center', i < 2 ? 'bg-mid' : 'bg-good']}>
					<span
						class={[
							'mx-auto grid size-14 place-items-center rounded-full text-page',
							i < 2 ? 'bg-mid-ink' : 'bg-good-ink'
						]}
					>
						<Icon size={28} />
					</span>
					<strong class="mt-2 block">{who}</strong>
					<span class="mt-1 flex flex-wrap justify-center gap-x-2 text-sm">
						{#each fields as f (f)}<span class="code">{f}</span>{/each}
					</span>
				</li>
			{/each}
		</ol>
		<div class="mt-3 grid gap-3 @3xl:grid-cols-2">
			<p class="flex gap-2.5">
				<TriangleAlert size={20} class="mt-0.5 shrink-0 text-mid-ink" /><span>
					<strong class="text-mid-ink">{L('Yellow: claimed.', 'Jaune : déclaré.')}</strong>
					{L(
						'The sender writes whatever they want, even fake Received fields and fake results.',
						"L'émetteur écrit ce qu'il veut, même de faux Received et de faux résultats."
					)}
				</span>
			</p>
			<p class="flex gap-2.5">
				<ShieldCheck size={20} class="mt-0.5 shrink-0 text-good-ink" /><span>
					<strong class="text-good-ink">{L('Green: observed.', 'Vert : constaté.')}</strong>
					{L(
						'Your servers write what they see, always above what was already there.',
						"Vos serveurs écrivent ce qu'ils voient, toujours au-dessus de ce qui était déjà là."
					)}
				</span>
			</p>
		</div>
	</section>

	<section>
		<h3 class="title">{L('The three checks', 'Les trois contrôles')}</h3>
		<div class="grid gap-4 @3xl:grid-cols-3">
			{#each checks as c, i (c.name)}
				{const Icon = $derived(CHECK_ICONS[i]!)}
				<div class="min-w-0 overflow-hidden rounded-lg bg-raised">
					<div class="flex items-center gap-3 bg-accent px-4 py-3 text-accent-contrast">
						<Icon size={28} />
						<h4 class="font-display text-2xl font-semibold text-accent-contrast">{c.name}</h4>
					</div>
					<div class="px-4 py-3.5">
						<p class="text-lg leading-snug font-semibold">{c.question}</p>
						<dl class="mt-3 grid gap-2.5 text-sm">
							<div>
								<dt class="text-muted">{L('Looks at', 'Regarde')}</dt>
								<dd>{c.reads}</dd>
							</div>
							<div>
								<dt class="text-muted">{L('Published in the DNS', 'Publié dans le DNS')}</dt>
								<dd class="code">{c.dns}</dd>
							</div>
							<div>
								<dt class="text-muted">{L('Defeated by', 'Mis en défaut par')}</dt>
								<dd>{c.breaks}</dd>
							</div>
						</dl>
					</div>
				</div>
			{/each}
		</div>
	</section>

	<section class="rounded-xl bg-accent-soft p-4 @3xl:p-8">
		<h3 class="title">{L('Simulate a DMARC decision', 'Simuler une décision DMARC')}</h3>
		<p class="mb-4 text-sm">
			{L(
				'One method that passes and is aligned is enough. Relaxed alignment, the most common.',
				"Il suffit d'une méthode réussie et alignée. Alignement souple, le plus courant."
			)}
		</p>
		<div class="grid gap-4 @3xl:grid-cols-3">
			<div>
				<label for="{uid}-f" class="text-sm font-semibold">
					{L('From domain', 'Domaine du From')}
				</label><input id="{uid}-f" class="mt-1 input" bind:value={sim.from} />
			</div>
			{#each [['SPF', spfOk], ['DKIM', dkimOk]] as [name, good] (name)}
				<fieldset class="min-w-0">
					<legend class="text-sm font-semibold">{name}</legend>
					<div class="mt-1 flex gap-2">
						{#if name === 'SPF'}
							<select
								aria-label={L('SPF result', 'Résultat SPF')}
								class="input w-auto"
								bind:value={sim.spf}
							>
								<option>pass</option><option>fail</option>
							</select><input
								aria-label={L('SPF domain', 'Domaine SPF')}
								class="input min-w-0"
								bind:value={sim.spfDomain}
							/>
						{:else}
							<select
								aria-label={L('DKIM result', 'Résultat DKIM')}
								class="input w-auto"
								bind:value={sim.dkim}
							>
								<option>pass</option><option>fail</option>
							</select><input
								aria-label={L('DKIM domain', 'Domaine DKIM')}
								class="input min-w-0"
								bind:value={sim.dkimDomain}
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
				</label><select id="{uid}-p" class="mt-1 input" bind:value={sim.policy}>
					<option value="none">{L('none, observe', 'none, observer')}</option><option
						value="quarantine"
					>
						{L('quarantine, spam folder', 'quarantine, indésirables')}
					</option><option value="reject">{L('reject, refuse', 'reject, refuser')}</option>
				</select>
			</div>
		</div>
		<p
			class="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-raised px-4 py-3.5 text-lg"
			role="status"
		>
			<strong>DMARC</strong>
			<Result result={ok ? 'pass' : 'fail'} />
			{outcome}
		</p>
	</section>
</div>
