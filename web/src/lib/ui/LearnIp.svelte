<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { Check, CircleQuestionMark, X } from '@lucide/svelte';
	import Marked from './Marked.svelte';

	const steps = $derived([
		{
			title: L('Find it', 'La trouver'),
			code: 'Received: from smtp.north-studio.example\n  (… [**192.0.2.25**])\n  by mx-in-01.enterprise.example',
			text: L(
				'Take the address in brackets on the line where your own server receives from outside. Skip internal ones: 10.x, 192.168.x, 172.16 to 172.31. Lower lines and X-Originating-IP can be forged.',
				"Prendre l'adresse entre crochets, sur la ligne où votre propre serveur reçoit de l'extérieur. Ignorer les adresses internes : 10.x, 192.168.x, 172.16 à 172.31. Les lignes plus basses et X-Originating-IP peuvent être inventées."
			)
		},
		{
			title: L('Ask its name', 'Demander son nom'),
			code: 'nslookup 192.0.2.25\n→ **smtp.north-studio.example**',
			text: L(
				'Then look up that name: it must lead back to the same address. Anyone can give their own address someone else’s name.',
				"Puis chercher ce nom : il doit ramener à la même adresse. N'importe qui peut donner à son adresse le nom d'un autre."
			)
		},
		{
			title: L('See who owns it', 'Voir à qui elle appartient'),
			code: 'whois 192.0.2.25\n→ **North Studio Hosting**, FR',
			text: L(
				'The operator says a lot: a mail provider, a rented server or a home connection. The country alone proves nothing.',
				"L'opérateur en dit long : fournisseur de messagerie, serveur loué ou box de particulier. Le pays seul ne prouve rien."
			)
		},
		{
			title: L('Compare with the sender', "Comparer avec l'expéditeur"),
			code: 'nslookup -type=txt north-studio.example\n→ v=spf1 **ip4:192.0.2.0/24** -all',
			text: L(
				'The SPF record is the list of servers the domain allows. Read it for the From domain, not only for the Return-Path.',
				"L'enregistrement SPF est la liste des serveurs que le domaine autorise. Le lire pour le domaine du From, pas seulement pour le Return-Path."
			)
		}
	]);
	const results = $derived([
		[
			Check,
			'bg-good',
			'text-good-ink',
			L('The name belongs to the sender’s domain', "Le nom est dans le domaine de l'expéditeur"),
			L(
				'The simple case: the company sends its own mail.',
				"Le cas simple : l'entreprise envoie elle-même."
			)
		],
		[
			CircleQuestionMark,
			'bg-low',
			'text-low-ink',
			L(
				'Another name, such as outlook.com, google.com or a mailing platform',
				"Un autre nom, comme outlook.com, google.com ou une plateforme d'envoi"
			),
			L(
				'Very common, and normal if the SPF record lists it or DKIM is signed by the sender’s domain. These providers also carry fraudsters’ mail, so the name alone does not clear the message.',
				"Très courant, et normal si le SPF le cite ou si DKIM est signé par le domaine de l'expéditeur. Ces fournisseurs transportent aussi le courrier des fraudeurs : le nom seul ne blanchit pas le message."
			)
		],
		[
			X,
			'bg-crit',
			'text-crit-ink',
			L(
				'No link at all: unknown host, home connection, not in the SPF record',
				'Aucun lien : hébergeur inconnu, box de particulier, absent du SPF'
			),
			L(
				'Suspicious. First rule out a forwarded message or a mailing list: the address is then that of the relay.',
				"Suspect. Écarter d'abord un transfert ou une liste de diffusion : l'adresse est alors celle du relais."
			)
		]
	] as const);
</script>

<ol class="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-4">
	{#each steps as s, i (i)}
		<li class="min-w-0 rounded-lg bg-raised p-4">
			<h3 class="flex items-center gap-2.5 font-sans text-lg leading-tight font-bold">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-full bg-accent font-display text-xl text-accent-contrast"
				>
					{i + 1}
				</span>
				{s.title}
			</h3>
			<div class="mt-3 rounded-sm bg-sunken px-2.5 py-2"><Marked code={s.code} /></div>
			<p class="mt-2.5">{s.text}</p>
		</li>
	{/each}
</ol>
<h3 class="mt-8 title">{L('What the answer means', 'Ce que dit la réponse')}</h3>
<ul class="grid gap-3 @3xl:grid-cols-3">
	{#each results as [Icon, fill, ink, name, text] (name)}
		<li class={['rounded-lg p-4', fill]}>
			<strong class={['flex gap-2.5', ink]}>
				<Icon size={20} class="mt-0.5 shrink-0" />{name}
			</strong>
			<p class="mt-2">{text}</p>
		</li>
	{/each}
</ul>
<p class="mt-4">
	{L(
		'Cachet finds the address for you. In Details, Authentication, the “Check in the DNS” button does steps 2 to 4.',
		"Cachet trouve l'adresse pour vous. Dans Détails, Authentification, le bouton « Vérifier dans le DNS » fait les étapes 2 à 4."
	)}
</p>
