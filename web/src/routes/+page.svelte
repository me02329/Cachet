<script lang="ts">
	import { L, read, type Text } from '#lib/i18n.svelte.ts';
	import { replaceState } from '$app/navigation';
	import { formatDate, formatDuration } from '#lib/core/date.ts';
	import { toJson, toMarkdown } from '#lib/core/extract.ts';
	import { summarize } from '#lib/core/summary.ts';
	import { openedFile } from '#lib/ui/api.ts';
	import AuthTable from '#lib/ui/AuthTable.svelte';
	import ContentView from '#lib/ui/ContentView.svelte';
	import Copy from '#lib/ui/Copy.svelte';
	import DelayChart from '#lib/ui/DelayChart.svelte';
	import { decodeFile, download } from '#lib/ui/files.ts';
	import Findings from '#lib/ui/Findings.svelte';
	import HeaderSheet from '#lib/ui/HeaderSheet.svelte';
	import HopTable from '#lib/ui/HopTable.svelte';
	import Iocs from '#lib/ui/Iocs.svelte';
	import { SEVERITY_FILL, SEVERITY_INK } from '#lib/ui/labels.ts';
	import LiveChecks from '#lib/ui/LiveChecks.svelte';
	import Linked from '#lib/ui/Linked.svelte';
	import Loader from '#lib/ui/Loader.svelte';
	import Postmark from '#lib/ui/Postmark.svelte';
	import RouteMap from '#lib/ui/RouteMap.svelte';
	import { session } from '#lib/ui/session.svelte.ts';
	import Settings from '#lib/ui/Settings.svelte';
	import { onMount, tick } from 'svelte';

	const a = $derived(session.analysis);
	let error = $state('');
	/** Heure locale, lue dans le navigateur : la page est prérendue. */
	let now = $state.raw<{ epoch: number; offset: number } | null>(null);
	let heading = $state<HTMLElement>();
	const from = $derived(a?.from[0]);
	const severity = $derived.by(() => {
		const level = a?.verdict.level;
		if (!level || level === 'none') return 'low';
		return level === 'unverifiable' ? 'info' : level;
	});
	/** Vues qui se lisent face aux en-têtes. Le contenu, lui, vient du corps. */
	const paired = $derived(!['champs', 'contenu'].includes(session.view));
	const took = $derived(
		a && a.route.total !== null && a.route.total >= 0 ? formatDuration(a.route.total) : ''
	);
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

	async function open(input: string | Uint8Array, label: Text) {
		error = '';
		session.open(input, label);
		await tick();
		window.scrollTo({ top: 0 });
		heading?.focus({ preventScroll: true });
	}
	onMount(async () => {
		now = { epoch: Date.now(), offset: -new Date().getTimezoneOffset() };
		// Fichier déposé sur l'exécutable : jeton à usage unique.
		const token = new URLSearchParams(location.search).get('ouvrir');
		if (!token) return;
		const bytes = await openedFile(token);
		await tick();
		replaceState('/', {});
		if (!bytes)
			return void (error = L(
				'The file handed over is no longer available. Open it from this page.',
				"Le fichier transmis n'est plus disponible. L'ouvrir depuis cette page."
			));
		const r = decodeFile(bytes);
		if ('error' in r) error = r.error;
		else await open(r.input, () => L('File opened with Cachet', 'Fichier ouvert avec Cachet'));
	});
	const stamp = () => new Date().toISOString().slice(0, 10);
</script>

<svelte:head>
	<title
		>{a
			? `${a.verdict.title} · Cachet`
			: L('Cachet, email header reader', "Cachet, lecteur d'en-têtes")}</title
	>
</svelte:head>

{#if error}<p role="alert" class="mb-4 font-medium text-crit-ink">{error}</p>{/if}

{#if !a}
	<div class="mx-auto max-w-4xl lg:pt-6">
		<div class="mb-5 flex items-end justify-between gap-8">
			<h1 class="text-4xl md:text-6xl">
				{L('Paste email headers', "Coller les en-têtes d'un courriel")}
			</h1>
			<div class="hidden w-80 shrink-0 text-accent md:block">
				{#if now}<Postmark {...now} />{/if}
			</div>
		</div>
		<Loader onload={open} />
		<details class="mt-2 text-sm">
			<summary class="w-fit text-muted">{L('Where to find them', 'Où les trouver')}</summary>
			<dl class="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
				{#each HOWTO as [name, text] (name)}<div>
						<dt class="font-medium">{name}</dt>
						<dd class="text-muted">{text}</dd>
					</div>{/each}
			</dl>
		</details>
	</div>
{:else if !a.message.headers.length}
	<h1 class="text-4xl">{L('No readable field', 'Aucun champ lisible')}</h1>
	<p class="mt-1 mb-4 text-muted">
		{read(session.label)}{L(': no email headers in it.', " : pas d'en-têtes de courriel.")}
	</p>
	<button class="btn btn-main" onclick={() => session.close()}>
		{L('Choose another message', 'Choisir un autre message')}
	</button>
{:else}
	<Linked {a} {paired}>
		<div class="flex flex-wrap items-start gap-x-8 gap-y-2">
			<div class="min-w-0 flex-1 basis-[34rem]">
				<h1 bind:this={heading} tabindex="-1" class="text-3xl break-words outline-none md:text-4xl">
					{a.subject || L('(no subject)', '(sans objet)')}
				</h1>
				<p class="mt-1 break-words">
					<strong>
						{from?.name || from?.address || L('No sender', 'Expéditeur absent')}
					</strong>{#if from?.name}<span class="ml-2 text-muted">{from.address}</span>{/if}
				</p>
				<p class="text-sm break-words text-muted">
					{L('to', 'à')}
					{a.to.map((x) => x.address || x.name).join(', ') ||
						L('no recipient', 'destinataire absent')}{a.date
						? `, ${L('on', 'le')} ${formatDate(a.date.epoch, a.date.offset)}`
						: ''}
				</p>
			</div>
			<div class="no-print flex flex-wrap items-center gap-x-5">
				<Copy text={() => toMarkdown(a)} label={L('Copy the report', 'Copier le rapport')} />
				<button
					class="quiet"
					onclick={() => download(`cachet-${stamp()}.md`, 'text/markdown', toMarkdown(a))}
				>
					Markdown
				</button>
				<button
					class="quiet"
					onclick={() => download(`cachet-${stamp()}.json`, 'application/json', toJson(a))}
				>
					JSON
				</button>
				<button class="quiet" onclick={() => window.print()}>{L('Print', 'Imprimer')}</button>
			</div>
		</div>

		<section
			aria-label="Conclusion"
			class={['mt-5 flex items-center gap-6 px-5 py-4', SEVERITY_FILL[severity]]}
		>
			<div class="min-w-0 flex-1">
				<p class={['font-display text-3xl leading-tight font-semibold', SEVERITY_INK[severity]]}>
					{a.verdict.title}
				</p>
				<p class="mt-1 max-w-4xl">{a.verdict.text}</p>
			</div>
			<div class={['hidden w-56 shrink-0 sm:block', SEVERITY_INK[severity]]}>
				<Postmark epoch={a.date?.epoch ?? null} offset={a.date?.offset ?? 0} />
			</div>
		</section>

		<div class="mt-7">
			{#if session.view === 'champs'}
				<HeaderSheet {a} />
			{:else if session.view === 'constats'}
				<p class="mb-7 max-w-4xl break-words">{summarize(a).join(' ')}</p>
				<Findings findings={a.findings} />
				<Settings />
			{:else if session.view === 'authentification'}
				<AuthTable {a} />
				<div class="mt-10"><LiveChecks {a} /></div>
			{:else if session.view === 'trajet'}
				{#if a.route.hops.length}
					<p class="mb-4">
						{L(
							`${a.route.hops.length} server${a.route.hops.length > 1 ? 's' : ''} crossed${took ? ` in ${took}` : ''}, from first to last.`,
							`${a.route.hops.length} serveur${a.route.hops.length > 1 ? 's traversés' : ' traversé'}${took ? ` en ${took}` : ''}, du premier au dernier.`
						)}
						{#if a.route.total !== null && a.route.total < 0}<strong class="text-crit-ink">
								{L('The timestamps contradict each other.', 'Les horodatages se contredisent.')}
							</strong>{/if}
						{#if !a.route.edge}{L(
								'No entry from outside was recognised.',
								"Aucune entrée depuis l'extérieur n'a été reconnue."
							)}{/if}
					</p>
					<RouteMap route={a.route} />
					<div class="mt-8"><HopTable hops={a.route.hops} /></div>
					<h2 class="mt-9 title">{L('Wait before each hop', 'Attente avant chaque saut')}</h2>
					<DelayChart hops={a.route.hops} />
				{:else}<p>
						{L(
							'No Received field: the message never travelled, or the copy is partial.',
							"Aucun champ Received : le message n'a pas circulé, ou la copie est partielle."
						)}
					</p>{/if}
			{:else if session.view === 'contenu'}
				<ContentView {a} />
			{:else}
				<Iocs {a} />
			{/if}
		</div>
	</Linked>
{/if}
