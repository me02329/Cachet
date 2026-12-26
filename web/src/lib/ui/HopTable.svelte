<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { formatDate, formatDuration } from '#lib/core/date.ts';
	import type { Hop } from '#lib/core/received.ts';
	import { encryptionLabel } from './labels.ts';
	import SourceLink from './SourceLink.svelte';
	let { hops }: { hops: Hop[] } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="overflow-x-auto"
	tabindex="0"
	role="region"
	aria-label={L('Details of the servers crossed', 'Détail des serveurs traversés')}
>
	<table class="grid-table min-w-[34rem]">
		<thead>
			<tr>
				<th>{L('Hop', 'Saut')}</th><th>{L('Received by', 'Reçu par')}</th><th>
					{L('Link', 'Liaison')}
				</th><th>{L('Time', 'Heure')}</th>
			</tr>
		</thead>
		<tbody>
			{#each hops as h (h.header.index)}
				<tr data-src={h.header.index}>
					<th scope="row"><SourceLink index={h.header.index} label={String(h.n)} /></th>
					<td>
						<span class="code font-semibold">{h.by ?? '?'}</span><span
							class={['ml-2 text-sm', h.trusted ? 'text-good-ink' : 'text-muted']}
						>
							{h.edge
								? L("entry into the recipient's system", 'entrée chez le destinataire')
								: h.trusted
									? L('observed', 'constaté')
									: L('claimed by the sender', "déclaré par l'émetteur")}
						</span>
						<span class="block code text-muted">
							{#if h.rdns || h.helo || h.ip}{L('from', 'de')}
								{h.rdns ?? h.helo ?? h.ip}{h.ip && (h.rdns || h.helo)
									? ` (${h.ip})`
									: ''}{h.rdnsUnknown ? L(', no DNS name', ', sans nom DNS') : ''}
							{:else}{L('local processing', 'traitement local')}{/if}
						</span>
						{#if h.rdns && h.helo && h.helo !== h.rdns}<span class="block text-sm text-muted">
								{L(`calls itself “${h.helo}”`, `s'annonce « ${h.helo} »`)}
							</span>{/if}
					</td>
					<td>
						{h.tls ?? encryptionLabel(h.encryption)}<span class="block text-sm text-muted">
							{h.protocol ?? ''}
						</span>
					</td>
					<td class="text-sm tabular-nums">
						{h.date ? formatDate(h.date.epoch, h.date.offset) : L('unreadable', 'illisible')}
						{#if h.delay !== null}<span
								class={['block', h.delay < -60_000 ? 'font-semibold text-crit-ink' : 'text-muted']}
							>
								{L('after', 'après')}
								{formatDuration(h.delay)}
							</span>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
