<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { session } from './session.svelte';
	const id = $props.id();
</script>

<details class="no-print border-t border-line pt-4">
	<summary class="font-semibold">{L('Analysis settings', "Réglages d'analyse")}</summary>
	<div class="mt-3 grid gap-4 md:grid-cols-2">
		<div>
			<label for="{id}-t" class="text-sm font-semibold">
				{L('Trusted servers', 'Serveurs de confiance')}
			</label>
			<input
				id="{id}-t"
				class="mt-1 input"
				bind:value={session.trusted}
				onchange={() => session.save()}
				placeholder={L('gateway.example.com, pphosted.com', 'passerelle.exemple.fr, pphosted.com')}
				autocomplete="off"
			/>
			<p class="mt-1 text-xs text-muted">
				{L(
					'Your receiving domains and gateways. Moves the trust boundary.',
					'Vos domaines de réception et passerelles. Déplace la limite de confiance.'
				)}
			</p>
		</div>
		<div>
			<label for="{id}-w" class="text-sm font-semibold">
				{L('Watched domains', 'Domaines surveillés')}
			</label>
			<input
				id="{id}-w"
				class="mt-1 input"
				bind:value={session.watched}
				onchange={() => session.save()}
				placeholder={L('example.com, supplier.com', 'exemple.fr, fournisseur.com')}
				autocomplete="off"
			/>
			<p class="mt-1 text-xs text-muted">
				{L(
					'Your domains and those of your partners. Lookalikes are reported.',
					'Vos domaines et ceux de vos partenaires. Leurs sosies sont signalés.'
				)}
			</p>
		</div>
	</div>
	<p class="mt-3 text-xs text-muted">
		{L(
			'Only these two settings, the theme and the language are kept, in this browser.',
			'Seuls ces deux réglages et le thème sont conservés, dans ce navigateur.'
		)}
	</p>
</details>
