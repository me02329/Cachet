<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { formatDate, formatDuration } from '#lib/core/date.ts';
	import type { Hop } from '#lib/core/received.ts';
	import { encryptionLabel } from './labels.ts';
	import ProofBelow from './ProofBelow.svelte';
	import Source from './Source.svelte';
	import { useTab } from './workspace.svelte.ts';
	let { hops }: { hops: Hop[] } = $props();
	const tab = useTab();
</script>

<ol class="border-t border-line">
	{#each hops as h (h.header.index)}
		<li
			class="grid cursor-pointer gap-x-6 gap-y-1 border-b border-line px-3 py-3 hover:bg-stripe @3xl:grid-cols-[1.25rem_minmax(0,1fr)_7rem_12rem]"
			data-item="hop{h.n}"
			data-on={tab.on(`hop${h.n}`)}
		>
			<strong class="hidden @3xl:block">{h.n}</strong>
			<div class="min-w-0">
				<strong class="@3xl:hidden">{h.n}.</strong>
				<strong class="break-words">{h.by ?? L('Unnamed server', 'Serveur non nommé')}</strong>
				<span class={['ml-1 text-sm', h.trusted ? 'text-good-ink' : 'text-muted']}>
					{h.edge
						? L("entry into the recipient's system", 'entrée chez le destinataire')
						: h.trusted
							? L('observed', 'constaté')
							: L('claimed by the sender', "déclaré par l'émetteur")}
				</span>
				<span class="block code text-muted">
					{#if h.rdns || h.helo || h.ip}{L('from', 'de')}
						{h.rdns ?? h.helo ?? h.ip}{h.ip && (h.rdns || h.helo) ? ` (${h.ip})` : ''}{h.rdnsUnknown
							? L(', no DNS name', ', sans nom DNS')
							: ''}
					{:else}{L('local processing', 'traitement local')}{/if}
				</span>
				{#if h.rdns && h.helo && h.helo !== h.rdns}<span class="block text-sm text-muted">
						{L(`calls itself “${h.helo}”`, `s'annonce « ${h.helo} »`)}
					</span>{/if}
				<Source proof={{ key: `hop${h.n}`, rows: [h.header.index], mark: '' }} />
			</div>
			<p class="text-sm">
				{h.tls ?? encryptionLabel(h.encryption)}<span
					class="ml-1.5 text-muted @3xl:ml-0 @3xl:block"
				>
					{h.protocol ?? ''}
				</span>
			</p>
			<p class="text-sm tabular-nums">
				{h.date ? formatDate(h.date.epoch, h.date.offset) : L('unreadable', 'illisible')}
				{#if h.delay !== null}<span
						class={['block', h.delay < -60_000 ? 'font-semibold text-crit-ink' : 'text-muted']}
					>
						{L('after', 'après')}
						{formatDuration(h.delay)}
					</span>{/if}
			</p>
			<ProofBelow id="hop{h.n}" />
		</li>
	{/each}
</ol>
