<script lang="ts">
	import { i18n, L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { checkBody, type BodyCheck } from '#lib/core/dkim.ts';

	let { a }: { a: Analysis } = $props();
	let bodies = $state.raw<BodyCheck[]>([]);
	const signatures = $derived(a.auth.signatures.filter((s) => s.domain));

	$effect(() => {
		const message = a.message;
		const list = signatures;
		// Les résultats portent des phrases : on les refait dans la langue choisie.
		void i18n.locale;
		bodies = [];
		let stale = false;
		void Promise.all(list.map((s) => checkBody(message, s))).then((r) => {
			if (!stale) bodies = r;
		});
		return () => (stale = true);
	});
</script>

{#if signatures.length}
	<h2 class="mt-10 title">{L('Body integrity', 'Intégrité du corps')}</h2>
	<ul class="grid gap-2">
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
							'The hash recomputed on this computer matches the signature. This alone does not prove that the signature is genuine.',
							"L'empreinte recalculée sur ce poste est celle de la signature. Cela ne suffit pas à prouver que la signature est vraie."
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
