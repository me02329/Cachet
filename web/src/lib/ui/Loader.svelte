<script lang="ts">
	import { i18n, L } from '#lib/i18n.svelte.ts';
	import { whyEmpty } from '#lib/core/intake.ts';
	import { SAMPLES } from '#lib/core/samples.ts';
	import { readFiles } from './files';
	import type { Source } from './workspace.svelte.ts';

	interface Props {
		onload: (files: Source[]) => void;
		/** Texte pas encore analysé : gardé par l'onglet. */
		text: string;
		multiple?: boolean;
		compact?: boolean;
		label?: string;
	}
	let {
		onload,
		text = $bindable(),
		multiple = false,
		compact = false,
		label = L('Paste the headers or the whole message', 'Coller les en-têtes ou le message complet')
	}: Props = $props();
	const id = $props.id();
	$effect(() => {
		// Message d'erreur écrit dans l'autre langue : effacé.
		void i18n.locale;
		error = '';
	});
	let error = $state('');
	let over = $state(false);
	let picker: HTMLInputElement;

	async function take(files: FileList | null | undefined) {
		if (!files?.length) return;
		error = '';
		const r = await readFiles(multiple ? [...files] : [files[0]!]);
		error = r.errors.join(' ');
		if (r.sources.length) onload(r.sources);
	}
	function submit(e?: Event) {
		e?.preventDefault();
		error = whyEmpty(text) ?? '';
		if (error) return;
		onload([{ input: text, label: () => L('Pasted text', 'Texte collé') }]);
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
		if (!e.dataTransfer?.files.length) return;
		e.preventDefault();
		e.stopPropagation();
		over = false;
		void take(e.dataTransfer.files);
	}}
>
	<label for={id} class={compact ? 'mb-1.5 block font-semibold' : 'sr-only'}>{label}</label>
	<div
		class={[
			'overflow-hidden rounded-md border border-field has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-accent',
			over ? 'bg-accent-soft' : 'bg-raised'
		]}
	>
		<textarea
			{id}
			bind:value={text}
			rows={compact ? 5 : 6}
			spellcheck="false"
			autocomplete="off"
			placeholder={L(
				'Paste the headers or the whole message, or drop an .eml or .msg file here',
				'Coller les en-têtes ou le message complet, ou déposer ici un fichier .eml ou .msg'
			)}
			class="block w-full resize-y px-4 py-3 code leading-relaxed outline-none placeholder:text-muted"
			onkeydown={(e) => {
				if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
			}}></textarea>
		<div class="flex flex-wrap items-center gap-3 border-t border-line p-2.5">
			<button class="btn btn-main" disabled={!text.trim()}>{L('Analyse', 'Analyser')}</button>
			<button type="button" class="btn" onclick={() => picker.click()}>
				{multiple ? L('Open files', 'Ouvrir des fichiers') : L('Open a file', 'Ouvrir un fichier')}
			</button>
			<input
				bind:this={picker}
				type="file"
				{multiple}
				accept=".eml,.msg,.txt,.mbox,message/rfc822"
				class="hidden"
				aria-label={L('Message file', 'Fichier de message')}
				onchange={async (e) => {
					const input = e.currentTarget;
					await take(input.files);
					input.value = '';
				}}
			/>
		</div>
	</div>
	{#if error}<p role="alert" class="mt-2 font-medium text-crit-ink">{error}</p>{/if}
	{#if !compact}<p class="mt-2 text-sm text-muted">
			{L(
				'Everything happens in your browser. Nothing is sent or saved.',
				"Tout se passe dans votre navigateur. Rien n'est envoyé ni enregistré."
			)}
		</p>{/if}
	{#if compact}
		<details class="mt-3 text-sm">
			<summary class="w-fit text-muted">{L('Try an example', 'Essayer un exemple')}</summary>
			<ul class="mt-2 flex flex-wrap gap-x-5 gap-y-1">
				{#each SAMPLES as s (s.id)}
					<li>
						<button
							type="button"
							class="link"
							title={s.hint()}
							onclick={() =>
								onload([
									{
										input: s.raw,
										label: () => L(`Example: ${s.title()}`, `Exemple : ${s.title()}`)
									}
								])}
						>
							{s.title()}
						</button>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</form>
