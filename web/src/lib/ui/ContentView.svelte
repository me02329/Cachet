<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { defang } from '#lib/core/extract.ts';
	import Copy from './Copy.svelte';

	let { a }: { a: Analysis } = $props();
	const content = $derived(a.content);
	let hashes = $state.raw<string[]>([]);

	$effect(() => {
		const files = content?.attachments ?? [];
		hashes = [];
		let stale = false;
		void Promise.all(
			files.map(async (f) => {
				const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(f.bytes));
				return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
			})
		).then((h) => {
			if (!stale) hashes = h;
		});
		return () => (stale = true);
	});
	const size = (n: number) =>
		n < 1024
			? `${n} ${L('B', 'o')}`
			: n < 1048576
				? `${Math.round(n / 1024)} ${L('KB', 'Ko')}`
				: L(`${(n / 1048576).toFixed(1)} MB`, `${(n / 1048576).toFixed(1).replace('.', ',')} Mo`);
</script>

{#if !content}
	<p class="text-muted">
		{L(
			'The body is not provided. Open the full .eml file to examine links and attachments.',
			"Le corps n'est pas fourni. Ouvrir le fichier .eml complet pour examiner les liens et les pièces jointes."
		)}
	</p>
{:else}
	<h2 class="title">{L('Links', 'Liens')} ({content.links.length})</h2>
	{#if content.links.length}
		<ul class="mb-5 max-h-96 divide-y divide-line overflow-auto border-y border-line text-sm">
			{#each content.links as l, i (i)}
				<li class="flex items-start gap-2 py-2.5">
					<div class="min-w-0 flex-1">
						{#if l.text}<p class="break-words">{l.text}</p>{/if}
						<p class="code text-muted">{defang(l.href)}</p>
						{#if l.target}<p class="mt-1">
								{l.encoded
									? L('Encoded address inside:', 'Adresse encodée à l’intérieur :')
									: L('Address inside:', 'Adresse à l’intérieur :')}
								<span class="code break-all">{defang(l.target)}</span>
							</p>{/if}
					</div>
					<Copy
						text={defang(l.href)}
						label={L('Copy the defanged link', 'Copier le lien neutralisé')}
						bare
					/>
				</li>
			{/each}
		</ul>
	{:else}<p class="mb-5 text-sm text-muted">{L('No web link.', 'Aucun lien web.')}</p>{/if}
	{#if content.remoteImages.length}
		<p class="mb-5 text-sm">
			{L('Images loaded from:', 'Images chargées depuis :')}
			<span class="code">
				{content.remoteImages.map(defang).join(', ')}
			</span>. {L(
				'Displaying them tells the sender the message was opened.',
				"Leur affichage signale l'ouverture à l'expéditeur."
			)}
		</p>
	{/if}
	<h2 class="title">{L('Attachments', 'Pièces jointes')} ({content.attachments.length})</h2>
	{#if content.attachments.length}
		<ul class="divide-y divide-line border-y border-line text-sm">
			{#each content.attachments as f, i (i)}
				<li class="py-2.5">
					<p class="flex flex-wrap items-center gap-2">
						<strong class="break-all">{f.name}</strong><span class="text-muted">
							{f.type}, {size(f.bytes.length)}
						</span>
						{#if f.risk}<span
								class={[
									'font-semibold',
									f.risk === 'executable' ? 'text-crit-ink' : 'text-mid-ink'
								]}
							>
								{f.risk === 'html'
									? L('web page', 'page web')
									: f.risk === 'executable'
										? L('executable', 'exécutable')
										: f.risk}
							</span>{/if}
						{#if f.disguised}<span class="font-semibold text-crit-ink">
								{L('misleading name', 'nom trompeur')}
							</span>{/if}
					</p>
					<p class="mt-1 flex items-center gap-1">
						<span class="min-w-0 code text-muted">
							SHA-256 {hashes[i] ?? '…'}
						</span>{#if hashes[i]}<Copy
								text={hashes[i]!}
								label={L(`Copy the hash of ${f.name}`, `Copier l'empreinte de ${f.name}`)}
								bare
							/>{/if}
					</p>
				</li>
			{/each}
		</ul>
	{:else}<p class="text-sm text-muted">{L('No attachment.', 'Aucune pièce jointe.')}</p>{/if}
{/if}
