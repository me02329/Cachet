<script lang="ts">
	import { i18n, L, type Locale } from '#lib/i18n.svelte.ts';
	import { SERVICES } from './api.ts';
	import { prefs, themes, workspace } from './workspace.svelte.ts';

	const id = $props.id();
	/** Les messages ouverts sont réanalysés : une preuve affichée pourrait ne plus correspondre. */
	function save() {
		prefs.save();
		for (const t of workspace.tabs) t.proof = null;
	}
	const count = $derived(workspace.messages.length);
</script>

<h1 class="text-4xl">{L('Settings', 'Réglages')}</h1>
<p class="mt-2 text-muted">
	{L(
		'Kept in this browser. Messages are never saved.',
		'Conservés dans ce navigateur. Les messages ne sont jamais enregistrés.'
	)}
</p>

<section class="mt-8 border-t border-line pt-5">
	<h2 class="title">{L('Analysis', 'Analyse')}</h2>
	<p class="mb-4 max-w-[68ch] text-muted" role="status">
		{count
			? L(
					`Applied at once to the ${count > 1 ? `${count} open messages` : 'open message'}.`,
					`Appliqués aussitôt ${count > 1 ? `aux ${count} messages ouverts` : 'au message ouvert'}.`
				)
			: L('Applied to every message you open.', 'Appliqués à chaque message ouvert.')}
	</p>
	<div class="grid gap-6 @3xl:grid-cols-2">
		<div>
			<label for="{id}-t" class="font-semibold">
				{L('Trusted servers', 'Serveurs de confiance')}
			</label>
			<input
				id="{id}-t"
				class="mt-1 input"
				bind:value={prefs.trusted}
				onchange={save}
				placeholder={L('gateway.example.com, pphosted.com', 'passerelle.exemple.fr, pphosted.com')}
				autocomplete="off"
			/>
			<p class="mt-1 text-sm text-muted">
				{L(
					'Your receiving domains and gateways. Moves the trust boundary.',
					'Vos domaines de réception et passerelles. Déplace la limite de confiance.'
				)}
			</p>
		</div>
		<div>
			<label for="{id}-w" class="font-semibold">
				{L('Watched domains', 'Domaines surveillés')}
			</label>
			<input
				id="{id}-w"
				class="mt-1 input"
				bind:value={prefs.watched}
				onchange={save}
				placeholder={L('example.com, supplier.com', 'exemple.fr, fournisseur.com')}
				autocomplete="off"
			/>
			<p class="mt-1 text-sm text-muted">
				{L(
					'Your domains and those of your partners. Lookalikes are reported.',
					'Vos domaines et ceux de vos partenaires. Leurs sosies sont signalés.'
				)}
			</p>
		</div>
	</div>
</section>

<section class="mt-8 border-t border-line pt-5">
	<h2 class="title">{L('DNS check', 'Contrôle DNS')}</h2>
	<div class="max-w-xl">
		<label for="{id}-dns" class="font-semibold">{L('Service asked', 'Service interrogé')}</label>
		<select
			id="{id}-dns"
			class="mt-1 input"
			bind:value={prefs.service}
			onchange={() => prefs.save()}
		>
			{#if prefs.server}<option value="local">
					{L('The DNS of this computer (Cachet.exe)', 'Le DNS de ce poste (Cachet.exe)')}
				</option>{/if}
			{#each Object.entries(SERVICES) as [value, s] (value)}<option {value}>{s.name}</option>{/each}
		</select>
		<p class="mt-1 text-sm text-muted">
			{L(
				'Only used when you press “Check in the DNS”. It receives domain names, never the message.',
				'Utilisé seulement quand vous cliquez sur « Vérifier dans le DNS ». Il reçoit des noms de domaine, jamais le message.'
			)}
		</p>
	</div>
</section>

<section class="mt-8 border-t border-line pt-5">
	<h2 class="title">{L('Display', 'Affichage')}</h2>
	<div class="grid gap-6 @3xl:grid-cols-2">
		<div>
			<label for="{id}-theme" class="font-semibold">{L('Theme', 'Thème')}</label>
			<select
				id="{id}-theme"
				class="mt-1 input"
				value={prefs.theme}
				onchange={(e) => prefs.chooseTheme(e.currentTarget.value)}
			>
				{#each themes() as [value, label] (value)}<option {value}>{label}</option>{/each}
			</select>
		</div>
		<div>
			<label for="{id}-lang" class="font-semibold">{L('Language', 'Langue')}</label>
			<select
				id="{id}-lang"
				class="mt-1 input"
				value={i18n.locale}
				onchange={(e) => i18n.set(e.currentTarget.value as Locale)}
			>
				<option value="en" lang="en">English</option><option value="fr" lang="fr">Français</option>
			</select>
		</div>
	</div>
</section>
