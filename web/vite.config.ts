import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// L'annonceur d'accessibilité de SvelteKit porte un attribut `style` fixe : on n'autorise que lui.
const kitRoot = readFileSync(
	new URL('./node_modules/@sveltejs/kit/src/runtime/components/root.svelte', import.meta.url),
	'utf8'
);
const announcer = /id="svelte-announcer"[^>]*style="([^"]+)"/.exec(kitRoot)?.[1];
if (!announcer) throw new Error("Style de l'annonceur SvelteKit introuvable : revoir la CSP.");
// Svelte normalise le style au moment de compiler : point-virgule final compris.
const announcerHashes = [announcer, `${announcer};`].map(
	(s) => `sha256-${createHash('sha256').update(s).digest('base64')}` as const
);

// Le script de thème de app.html n'est pas connu de SvelteKit : on l'autorise par son empreinte.
const themeScript = /<script>([\s\S]*?)<\/script>/.exec(
	readFileSync(new URL('./src/app.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
)?.[1];
if (!themeScript) throw new Error('Script de thème introuvable dans app.html : revoir la CSP.');
const themeHash = `sha256-${createHash('sha256').update(themeScript).digest('base64')}` as const;

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Un seul fichier HTML, ouvert sans serveur : tout est intégré, les pages passent par le #.
			output: { bundleStrategy: 'inline' },
			router: { type: 'hash' },
			// Les en-têtes collés sont privés et hostiles : aucune autre origine n'est joignable.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['none'],
					'script-src': [themeHash],
					'style-src': [],
					'style-src-attr': ['unsafe-hashes', ...announcerHashes],
					'img-src': ['data:'],
					'font-src': ['data:'],
					// DNS sur demande ; « self » : Cachet.exe, quand c'est lui qui sert la page.
					'connect-src': ['self', 'https://cloudflare-dns.com', 'https://dns.google'],
					'base-uri': ['none'],
					'form-action': ['none']
				}
			}
		})
	],
	build: { assetsInlineLimit: Infinity },
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node',
		expect: { requireAssertions: true },
		coverage: {
			provider: 'v8',
			include: ['src/lib/core/**/*.ts'],
			exclude: ['**/*.test.ts'],
			reporter: ['text', 'html']
		}
	}
});
