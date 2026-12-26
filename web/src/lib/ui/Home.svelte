<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { SAMPLES } from '#lib/core/samples.ts';
	import Loader from './Loader.svelte';
	import { useTab, workspace } from './workspace.svelte.ts';

	const tab = useTab();
	const HOWTO = $derived([
		[
			L('Classic Outlook', 'Outlook classique'),
			L(
				'Open the message in its own window, then File, Properties, “Internet headers”. Or drag the message to the desktop to get an .msg file.',
				'Ouvrir le message dans sa fenêtre, puis Fichier, Propriétés, « En-têtes Internet ». Ou glisser le message sur le bureau pour obtenir un .msg.'
			)
		],
		[
			L('Outlook on the web and new Outlook', 'Outlook web et nouveau'),
			L(
				'“…” menu of the message, View, View message source.',
				'Menu « … » du message, Affichage, Afficher la source du message.'
			)
		],
		[
			'Gmail',
			L(
				'“⋮” menu of the message, “Show original”, then “Download original”.',
				'Menu « ⋮ » du message, « Afficher l’original », puis « Télécharger l’original ».'
			)
		],
		['Thunderbird', L('Ctrl+U, or File, Save as.', 'Ctrl+U, ou Fichier, Enregistrer sous.')],
		['Apple Mail', L('View, Message, Raw Source.', 'Présentation, Message, Contenu brut.')]
	]);
	const TOOLS = $derived([
		[
			'learn',
			L('Learn', 'Comprendre'),
			L('SPF, DKIM and DMARC, with a simulator', 'SPF, DKIM et DMARC, avec un simulateur')
		],
		[
			'glossary',
			L('Glossary', 'Lexique'),
			L('What each header field means', 'Ce que veut dire chaque champ')
		],
		[
			'compare',
			L('Compare', 'Comparer'),
			L('A doubtful message next to a genuine one', 'Un message douteux face à un vrai')
		]
	] as const);
</script>

<div class="mx-auto max-w-3xl @3xl:pt-10">
	<h1 class="text-4xl @2xl:text-[3.3rem]">
		{L('Where does this email really come from?', "D'où vient vraiment ce courriel ?")}
	</h1>
	<p class="mt-3 mb-6 max-w-[58ch] text-lg">
		{L(
			'Paste its headers: Cachet shows who sent it, which servers it crossed and what is wrong, with the proof.',
			"Collez ses en-têtes : Cachet montre qui l'a envoyé, par où il est passé et ce qui cloche, preuve à l'appui."
		)}
	</p>
	<Loader bind:text={tab.draft} onload={(files) => workspace.openAll(files, tab)} multiple />
	<details class="mt-3">
		<summary class="w-fit text-link">
			{L('Where to find the headers', 'Où trouver les en-têtes')}
		</summary>
		<dl class="mt-3 grid gap-x-8 gap-y-3 text-sm @2xl:grid-cols-2">
			{#each HOWTO as [name, text] (name)}<div>
					<dt class="font-semibold">{name}</dt>
					<dd class="text-muted">{text}</dd>
				</div>{/each}
		</dl>
	</details>

	<section class="mt-10">
		<h2 class="title">{L('Try an example', 'Essayer un exemple')}</h2>
		<ul class="gap-x-10 @2xl:columns-2">
			{#each SAMPLES as s (s.id)}
				<li class="break-inside-avoid border-t border-line">
					<button
						class="w-full px-1 py-2 text-left hover:bg-stripe"
						onclick={() =>
							tab.open(s.raw, () => L(`Example: ${s.title()}`, `Exemple : ${s.title()}`))}
					>
						<strong class="block font-semibold">{s.title()}</strong>
						<span class="block text-sm text-muted">{s.hint()}</span>
					</button>
				</li>
			{/each}
		</ul>
	</section>

	<section class="mt-10">
		<h2 class="title">{L('Go further', 'Aller plus loin')}</h2>
		<ul class="grid gap-x-10 @2xl:grid-cols-3">
			{#each TOOLS as [tool, name, text] (tool)}
				<li class="border-t border-line">
					<button
						class="w-full px-1 py-2 text-left hover:bg-stripe"
						onclick={() => workspace.openTool(tool)}
					>
						<strong class="block font-semibold text-link">{name}</strong>
						<span class="block text-sm text-muted">{text}</span>
					</button>
				</li>
			{/each}
		</ul>
	</section>
</div>
