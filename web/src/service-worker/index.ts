/**
 * Garde l'interface en cache : le favori fonctionne même si l'exécutable est arrêté.
 * Aucune donnée analysée ne passe ici ; /api n'est jamais mis en cache.
 */
import { version } from '$app/env';
import { assets, immutable, prerendered } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE = `cachet-${version}`;
const FILES = [...immutable, ...assets, ...prerendered].map(
	(x) => new URL(x.path, self.location.origin).pathname
);

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((c) => c.addAll(FILES))
			.then(() => self.skipWaiting())
	);
});
self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((k) => k.startsWith('cachet-') && k !== CACHE).map((k) => caches.delete(k))
				)
			)
			.then(() => self.clients.claim())
	);
});
self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);
	if (
		event.request.method !== 'GET' ||
		url.origin !== self.location.origin ||
		url.pathname.startsWith('/api/')
	)
		return;
	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			const cached = await cache.match(url.pathname);
			// Fichiers à nom haché : jamais modifiés. Le reste vient d'abord de l'exécutable, à jour.
			if (cached && url.pathname.includes('/immutable/')) return cached;
			try {
				return await fetch(event.request);
			} catch (error) {
				if (cached) return cached;
				throw error;
			}
		})()
	);
});
