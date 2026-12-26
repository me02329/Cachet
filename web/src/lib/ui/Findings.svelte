<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { SEVERITIES, severityLabel, type Finding } from '#lib/core/rules.ts';
	import { SEVERITY_INK } from './labels';
	import SourceLink from './SourceLink.svelte';

	let { findings }: { findings: Finding[] } = $props();
	const groups = $derived(
		SEVERITIES.map((s) => ({
			s,
			list: findings
				.filter((f) => f.severity === s)
				.map((f) => ({
					...f,
					headers: [...new Set(f.evidence.flatMap((e) => (e.header === null ? [] : [e.header])))],
					other: f.evidence.filter((e) => e.header === null)
				}))
		})).filter((g) => g.list.length)
	);
</script>

{#each groups as { s, list } (s)}
	<section class="mb-8">
		<h2 class={['title border-b border-current pb-1', SEVERITY_INK[s]]}>
			{severityLabel(s)} <span class="font-normal">({list.length})</span>
		</h2>
		<ul>
			{#each list as f, i (f.id + i)}
				<li
					class="border-b border-line px-3 py-3"
					data-id={f.id}
					data-mark={/^(spf|dkim|dmarc)/.test(f.id) ? `${f.id.split('-')[0]}=` : undefined}
					data-src={f.headers.length ? f.headers.join(',') : undefined}
				>
					<h3 class="font-semibold break-words">{f.title}</h3>
					<p class="mt-0.5 break-words">{f.why}</p>
					{#if f.legit}<p class="mt-1 text-sm text-muted">
							{L('Possible harmless explanation:', 'Explication anodine possible :')}
							{f.legit}
						</p>{/if}
					{#each f.other as e, j (j)}<p class="mt-1 code text-muted">{e.text}</p>{/each}
					{#if f.headers.length}<p class="no-print mt-1.5 flex flex-wrap gap-x-4 text-sm">
							{#each f.headers as h (h)}<SourceLink index={h} />{/each}
						</p>{/if}
				</li>
			{/each}
		</ul>
	</section>
{:else}<p>{L('No rule was triggered.', "Aucune règle ne s'est déclenchée.")}</p>{/each}
