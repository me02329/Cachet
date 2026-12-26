/** Contraste WCAG AA lu dans app.css, repris d'Ariane. axe vérifie le rendu ; ici, toutes les paires. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const file = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const themes = Object.fromEntries(
	[...file('app.css').matchAll(/\[data-theme='([a-z]+)'\]\s*\{([^}]*)\}/g)].map(
		([, name, body]) => [
			name!,
			Object.fromEntries(
				[...body!.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)].map(([, k, v]) => [k!, v!])
			)
		]
	)
);
const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const s = parseInt(hex.slice(i, i + 2), 16) / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
	const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (hi! + 0.05) / (lo! + 0.05);
};

const LEVELS = ['crit', 'high', 'mid', 'low', 'info', 'good'];
const TEXT: [string, string][] = [
	...['page', 'raised', 'sunken', 'stripe', 'accent-soft', ...LEVELS].map(
		(bg) => ['ink', bg] as [string, string]
	),
	...['page', 'raised', 'sunken', 'stripe', 'accent-soft'].map(
		(bg) => ['muted', bg] as [string, string]
	),
	...['page', 'raised', 'accent-soft'].map((bg) => ['link', bg] as [string, string]),
	...['page', 'raised', 'stripe', 'accent-soft'].map((bg) => ['name', bg] as [string, string]),
	...LEVELS.flatMap((l) => [l, 'page', 'raised'].map((bg) => [`${l}-ink`, bg] as [string, string])),
	['heading', 'page'],
	['accent-contrast', 'accent'],
	['accent-contrast', 'accent-hover'],
	['side-ink', 'side'],
	['side-ink', 'side-hover'],
	['side-muted', 'side'],
	['side-muted', 'side-hover'],
	['side-on-ink', 'side-on']
];

describe('thèmes', () => {
	it('mêmes noms dans la feuille de style, le script de démarrage et le menu', () => {
		const names = Object.keys(themes).sort();
		const boot = /\[('[^\]]+)\]\.indexOf/.exec(file('app.html'))![1]!;
		expect(boot.match(/[a-z]+/g)!.sort()).toEqual(names);
		const menu = /const themes = [^]*?as const/.exec(file('lib/ui/workspace.svelte.ts'))![0];
		expect([...menu.matchAll(/\['([a-z]+)'/g)].map((m) => m[1]!).sort()).toEqual(
			[...names, 'systeme'].sort()
		);
	});
	it.each(['clair', 'sombre', 'sepia', 'contraste'])('%s : textes ≥ 4,5:1', (name) => {
		const t = themes[name]!;
		const weak = TEXT.map(([fg, bg]) => ({ pair: `${fg} / ${bg}`, r: ratio(t[fg]!, t[bg]!) }));
		// `!(r >= 4.5)` attrape aussi une couleur manquante (NaN).
		expect(weak.filter(({ r }) => !(r >= 4.5))).toEqual([]);
	});
});
