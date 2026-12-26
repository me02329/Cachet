<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import type { Analysis } from '#lib/core/analyze.ts';
	import { defang } from '#lib/core/extract.ts';
	import { formatDate } from '#lib/core/date.ts';
	import type { Protection } from '#lib/core/protection.ts';
	import { FileSearch, KeyRound, Lock, Signature } from '@lucide/svelte';
	import Copy from './Copy.svelte';
	import { workspace } from './workspace.svelte.ts';

	let { a }: { a: Analysis } = $props();
	const content = $derived(a.content);
	/** Contenu illisible : une liste vide ne veut pas dire « rien trouvé ». */
	const locked = $derived(content?.protection.some((p) => p.what === 'encrypted'));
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
	const ABOUT: Record<Protection['what'], () => [string, string]> = $derived({
		signed: () => [
			L('signature', 'signature'),
			L(
				'Present, not verified here: that needs the public key of the signer. Anyone can add a signature block, so it proves nothing until checked in your mail client.',
				"Présente, non vérifiée ici : il faut la clé publique du signataire. N'importe qui peut ajouter un bloc de signature : il ne prouve rien tant que la messagerie ne l'a pas vérifié."
			)
		],
		encrypted: () => [
			L('encrypted content', 'contenu chiffré'),
			L(
				'Only the recipient can read it. Its links and attachments cannot be examined here.',
				'Seul le destinataire peut le lire. Ses liens et ses pièces jointes ne peuvent pas être examinés ici.'
			)
		],
		key: () => [
			L('public key', 'clé publique'),
			L(
				'Attached by the sender. It comes with the message, so it does not prove who they are.',
				"Jointe par l'expéditeur. Elle arrive avec le message : elle ne prouve pas son identité."
			)
		]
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
	{#if content.protection.length}
		<h3 class="title">{L('Signature and encryption', 'Signature et chiffrement')}</h3>
		<ul class="mb-6 divide-y divide-line border-y border-line text-sm" data-protection>
			{#each content.protection as p, i (i)}
				{const [name, about] = $derived(ABOUT[p.what]())}
				{const Icon = $derived({ signed: Signature, encrypted: Lock, key: KeyRound }[p.what])}
				<li class="flex gap-3 py-2.5">
					<Icon size={18} class="mt-0.5 shrink-0 text-muted" />
					<div class="min-w-0">
						<strong>{p.format}, {name}</strong>
						<p>{about}</p>
						{#if p.keys.length}<p class="text-muted">
								{p.what === 'encrypted' ? L('For key', 'Pour la clé') : L('Key', 'Clé')}
								<span class="code">{p.keys.join(', ')}</span>{#if p.date !== null}, {formatDate(
										p.date
									)}{/if}
							</p>{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
	<h3 class="title">{L('Links', 'Liens')} ({content.links.length})</h3>
	{#if content.links.length}
		<ul class="mb-5 divide-y divide-line border-y border-line text-sm">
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
	{:else}<p class="mb-5 text-sm text-muted">
			{locked
				? L('Not readable: the content is encrypted.', 'Illisibles : le contenu est chiffré.')
				: L('No web link.', 'Aucun lien web.')}
		</p>{/if}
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
	<h3 class="title">{L('Attachments', 'Pièces jointes')} ({content.attachments.length})</h3>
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
					{#if f.message}<p class="mt-1">
							{L(
								'An email attached to this one, often a message someone reports.',
								"Un courriel joint à celui-ci, souvent un message que quelqu'un signale."
							)}
							<button
								class="no-print ml-1 quiet"
								onclick={() => workspace.openAll([{ input: f.bytes, label: f.name }])}
							>
								<FileSearch size={16} />{L('Analyse it in a tab', "L'analyser dans un onglet")}
							</button>
						</p>{/if}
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
	{:else}<p class="text-sm text-muted">
			{locked
				? L('Not readable: the content is encrypted.', 'Illisibles : le contenu est chiffré.')
				: L('No attachment.', 'Aucune pièce jointe.')}
		</p>{/if}
{/if}
