<script lang="ts">
	import { i18n, L, type Text } from '#lib/i18n.svelte.ts';
	import { whyEmpty } from '#lib/core/intake.ts';
	import { SAMPLES } from '#lib/core/samples.ts';
	import { readFile } from './files';

	interface Props {
		onload: (input: string | Uint8Array, label: Text) => void;
		compact?: boolean;
		label?: string;
	}
	let {
		onload,
		compact = false,
		label = L('Paste the headers or the whole message', 'Coller les en-têtes ou le message complet')
	}: Props = $props();
	const id = $props.id();
	const placeholder = 'Received: from …\nAuthentication-Results: …\nFrom: …';
	let text = $state('');
	$effect(() => {
		// Message d'erreur écrit dans l'autre langue : effacé.
		void i18n.locale;
		error = '';
	});
	let error = $state('');
	let over = $state(false);
	let picker: HTMLInputElement;

	async function take(file: File | undefined) {
		if (!file) return;
		error = '';
		const r = await readFile(file);
		if ('error' in r) error = r.error;
		else onload(r.input, file.name);
	}
	function submit(e?: Event) {
		e?.preventDefault();
		error = whyEmpty(text) ?? '';
		if (error) return;
		onload(text, () => L('Pasted text', 'Texte collé'));
	}
</script>

<form
	onsubmit={submit}
	ondragover={(e) => {
		e.preventDefault();
		over = true;
	}}
	ondragleave={() => (over = false)}
	ondrop={(e) => {
		e.preventDefault();
		over = false;
		void take(e.dataTransfer?.files[0]);
	}}
>
	<label for={id} class={compact ? 'mb-1.5 block font-semibold' : 'sr-only'}>{label}</label>
	<textarea
		{id}
		bind:value={text}
		rows={compact ? 8 : 16}
		spellcheck="false"
		autocomplete="off"
		{placeholder}
		class={['input code leading-relaxed', over && 'border-accent bg-accent-soft']}
		onkeydown={(e) => {
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
		}}></textarea>
	{#if error}<p role="alert" class="mt-2 font-medium text-crit-ink">{error}</p>{/if}
	<div class="mt-3 flex flex-wrap items-center gap-3">
		<button class="btn btn-main" disabled={!text.trim()}>{L('Analyse', 'Analyser')}</button>
		<button type="button" class="btn" onclick={() => picker.click()}>
			{L('Open an .eml or .msg file', 'Ouvrir un fichier .eml ou .msg')}
		</button>
		{#if !compact}<span class="text-sm text-muted">
				{L('Nothing is sent or saved.', "Rien n'est envoyé ni enregistré.")}
			</span>{/if}
		<input
			bind:this={picker}
			type="file"
			accept=".eml,.msg,.txt,.mbox,message/rfc822"
			class="hidden"
			aria-label={L('Message file', 'Fichier de message')}
			onchange={(e) => {
				void take(e.currentTarget.files?.[0]);
				e.currentTarget.value = '';
			}}
		/>
	</div>
	<details class="mt-6 text-sm">
		<summary class="w-fit text-muted">{L('Try an example', 'Essayer un exemple')}</summary>
		<ul class="mt-2 flex flex-wrap gap-x-5 gap-y-1">
			{#each SAMPLES as s (s.id)}
				<li>
					<button
						type="button"
						class="link"
						title={s.hint()}
						onclick={() =>
							onload(s.raw, () => L(`Example: ${s.title()}`, `Exemple : ${s.title()}`))}
					>
						{s.title()}
					</button>
				</li>
			{/each}
		</ul>
	</details>
</form>
