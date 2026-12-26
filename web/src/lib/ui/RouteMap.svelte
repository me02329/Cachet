<script lang="ts">
	import { L } from '#lib/i18n.svelte.ts';
	import { formatDuration } from '#lib/core/date.ts';
	import type { Route } from '#lib/core/received.ts';
	import { Inbox, Laptop, Lock, LockOpen, Server, ShieldCheck } from '@lucide/svelte';
	import { encryptionLabel } from './labels.ts';
	import { measure } from './measure.ts';
	import ProofBelow from './ProofBelow.svelte';
	import { useTab } from './workspace.svelte.ts';

	/**
	 * Trajet en deux zones : ce que l'émetteur déclare, ce que la réception a constaté.
	 * Couché s'il y a la place, debout sinon : les noms restent entiers dans les deux cas.
	 */
	let { route }: { route: Route } = $props();
	const tab = useTab();
	let room = $state(760);
	const watchRoom = measure((w) => (room = w));

	/** L'origine, puis chaque serveur récepteur avec la liaison qui y mène. */
	const nodes = $derived.by(() => {
		const { hops } = route;
		const origin = hops[0];
		const known = origin && (origin.helo || origin.ip || origin.rdns);
		return [
			...(known
				? [
						{
							n: 0,
							src: origin.header.index,
							name: origin.rdns ?? origin.helo ?? origin.ip ?? '?',
							ip: origin.ip,
							hop: null,
							icon: Laptop
						}
					]
				: []),
			...hops.map((h, i) => ({
				n: h.n,
				src: h.header.index,
				name: h.by ?? L('Unnamed server', 'Serveur non nommé'),
				ip: null,
				hop: i || known ? h : null,
				icon: h.edge ? ShieldCheck : i === hops.length - 1 ? Inbox : Server
			}))
		];
	});
	/** Début de la zone constatée. */
	const cut = $derived(route.edge ? nodes.findIndex((x) => x.n === route.edge!.n) : nodes.length);
	const zones = $derived(
		[
			{ seen: false, list: nodes.slice(0, cut) },
			{ seen: true, list: nodes.slice(cut) }
		].filter((z) => z.list.length)
	);
	const flat = $derived(room / Math.max(1, nodes.length) >= 158);
	const open = $derived(nodes.findIndex((x) => tab.proof?.key === `map${x.n}`));
	const late = (delay: number | null | undefined) =>
		delay !== null && delay !== undefined && (delay < -60_000 || delay > 3_600_000);
</script>

<div {@attach watchRoom}></div>
<div
	class={['relative flex border border-line', flat ? '' : 'flex-col']}
	role="group"
	aria-label={L(
		`Route of the message: ${nodes.map((n) => n.name).join(', then ')}`,
		`Trajet du message : ${nodes.map((n) => n.name).join(', puis ')}`
	)}
>
	{#each zones as z (z.seen)}
		<div
			class={['min-w-0', z.seen ? 'bg-good' : 'bg-raised']}
			style:flex={flat ? `${z.list.length} 1 0` : undefined}
		>
			<p
				class={[
					'px-3 pt-2.5 text-sm font-semibold',
					z.seen ? 'text-good-ink' : 'text-muted',
					z.seen && !flat && zones.length > 1 && 'border-t-2 border-dashed border-good-ink'
				]}
			>
				{z.seen
					? L('Observed on reception', 'Constaté à la réception')
					: route.edge
						? L('Claimed by the sender', "Déclaré par l'émetteur")
						: L('Not confirmed', 'Non confirmé')}
			</p>
			<ol class={flat ? 'flex pt-10 pb-5' : 'px-3 pt-1 pb-3'}>
				{#each z.list as node (node.n)}
					{const hop = $derived(node.hop)}
					{const Icon = $derived(node.icon)}
					{const line = $derived(
						hop?.encryption === 'encrypted'
							? 'border-good-ink border-solid'
							: hop?.encryption === 'cleartext'
								? 'border-crit-ink border-dashed'
								: 'border-field border-dashed'
					)}
					<li
						data-node={node.n}
						class={['relative min-w-0', flat ? 'flex-1 basis-0 px-2 text-center' : 'pl-14']}
					>
						{#if hop}
							{#if flat}<span class={['absolute top-[21px] right-1/2 w-full border-t-2', line]}
								></span>{:else}<span
									class={['absolute top-0 left-[21px] h-[calc(100%-1rem)] border-l-2', line]}
								></span>{/if}
							<span
								class={[
									'z-10 flex w-max items-center gap-1.5 text-xs',
									flat
										? 'absolute -top-7 left-0 max-w-full -translate-x-1/2 flex-col rounded-sm'
										: 'relative py-2.5'
								]}
							>
								<span
									class={[
										'flex items-center gap-1 rounded-full border bg-raised px-2 py-0.5 font-semibold',
										hop.encryption === 'encrypted'
											? 'border-good-ink text-good-ink'
											: hop.encryption === 'cleartext'
												? 'border-crit-ink text-crit-ink'
												: 'border-field text-muted'
									]}
								>
									{#if hop.encryption === 'encrypted'}<Lock size={12} />
									{:else if hop.encryption === 'cleartext'}<LockOpen size={12} />{/if}
									{hop.tls ?? encryptionLabel(hop.encryption)}
								</span>
								{#if hop.delay !== null}<span
										class={[
											flat && 'mt-7',
											late(hop.delay) ? 'font-semibold text-crit-ink' : 'text-muted'
										]}
									>
										{hop.delay < 0 ? '' : '+'}{formatDuration(hop.delay)}
									</span>{/if}
							</span>
						{/if}
						<span
							class={[
								'z-10 grid size-11 place-items-center rounded-full border-2 bg-raised',
								flat ? 'relative mx-auto' : 'absolute bottom-0 left-0',
								tab.proof?.key === `map${node.n}`
									? 'border-accent text-accent ring-4 ring-accent-soft'
									: z.seen
										? 'border-good-ink text-good-ink'
										: 'border-ink text-ink'
							]}
						>
							<Icon size={20} />
						</span>
						<span
							class={['block min-w-0', flat ? 'mt-2' : 'flex min-h-12 flex-col justify-center']}
						>
							<span class="block text-xs text-muted">
								{node.n
									? node.icon === ShieldCheck
										? L(`Hop ${node.n}, entry`, `Saut ${node.n}, entrée`)
										: L(`Hop ${node.n}`, `Saut ${node.n}`)
									: L('Origin', 'Origine')}
							</span>
							<strong class="block text-sm leading-snug break-words">
								<!-- Coupure possible après un point, pas au milieu d'un mot. -->
								{#each node.name.split(/(?<=\.)/) as part, k (k)}{part}<wbr />{/each}
							</strong>
							{#if node.ip && node.ip !== node.name}<span class="block code text-xs text-muted">
									{node.ip}
								</span>{/if}
						</span>
						<!-- Toute la case est cliquable, au clavier aussi. -->
						<button
							class="no-print absolute inset-0 z-20 rounded-sm"
							aria-expanded={tab.proof?.key === `map${node.n}`}
							aria-label={L(
								`Show the proof for ${node.name}`,
								`Montrer la preuve pour ${node.name}`
							)}
							title={L('Show the proof', 'Montrer la preuve')}
							onclick={() => tab.toggle({ key: `map${node.n}`, rows: [node.src], mark: '' })}
						></button>
					</li>
				{/each}
			</ol>
		</div>
	{/each}
</div>
{#if open >= 0}
	<div class="relative">
		{#if flat}<span
				class="no-print absolute -top-0.5 size-3 -translate-x-1/2 rotate-45 bg-accent"
				style:left="{((open + 0.5) / nodes.length) * 100}%"
			></span>{/if}
		<ProofBelow id="map{nodes[open]!.n}" />
	</div>
{/if}
