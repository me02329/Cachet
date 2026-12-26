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

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ strict: true }),
			// Les en-têtes collés sont privés et hostiles : aucune origine externe n'est joignable.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['none'],
					'script-src': ['self'],
					'style-src': ['self'],
					'style-src-attr': ['unsafe-hashes', ...announcerHashes],
					'img-src': ['self'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'worker-src': ['self'],
					'manifest-src': ['self'],
					'base-uri': ['none'],
					'form-action': ['none']
				}
			}
		})
	],
	build: { assetsInlineLimit: 0 },
	server: { proxy: { '/api': 'http://127.0.0.1:47821' } },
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
