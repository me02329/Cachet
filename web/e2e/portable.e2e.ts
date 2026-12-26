import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const EXE = process.env.CACHET_EXE ?? '../dist/Cachet.exe';
const PORT = 47991;
const BASE = `http://127.0.0.1:${PORT}`;
const HEADERS = { 'X-Cachet': '1' };

async function start(...args: string[]): Promise<ChildProcess> {
	const p = spawn(EXE, ['--no-open', '--port', String(PORT), ...args]);
	await expect
		.poll(() =>
			fetch(`${BASE}/api/status`, { headers: HEADERS }).then(
				(r) => r.ok,
				() => false
			)
		)
		.toBe(true);
	return p;
}

test.describe.configure({ mode: 'serial' });

test('le favori fonctionne même application arrêtée', async ({ page }) => {
	const app = await start();
	try {
		await page.goto(BASE);
		await page.evaluate(() => navigator.serviceWorker.ready);
		await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
		const done = once(app, 'exit');
		await page.getByRole('button', { name: 'Quit the application' }).click();
		await expect(page.getByText('The application is stopped')).toBeVisible();
		await done;
		for (const path of ['/glossary', '/']) await page.goto(BASE + path);
		await page.getByText('Try an example').click();
		await page.getByRole('button', { name: 'Fake supplier' }).click();
		await expect(page.getByText('Strong signs of spoofing')).toBeVisible();
	} finally {
		app.kill();
	}
});

/** Première ligne écrite par `--no-open` : l'adresse que le navigateur aurait ouverte. */
async function printedUrl(p: ChildProcess): Promise<string> {
	const [chunk] = (await once(p.stdout!, 'data')) as [Buffer];
	return chunk.toString().trim();
}

test('fichier glissé sur l’exécutable, au premier et au second lancement', async ({
	page
}, info) => {
	const launch = async (subject: string) => {
		const file = info.outputPath(`reçu ${subject}.eml`);
		await writeFile(file, `From: a@b.example\r\nSubject: ${subject}\r\n\r\ncorps`);
		const process = spawn(EXE, ['--no-open', '--port', String(PORT), file]);
		return { process, url: await printedUrl(process) };
	};
	const first = await launch('premier');
	try {
		for (const [subject, url] of [
			['premier', first.url],
			['second', (await launch('second')).url]
		] as const) {
			await page.goto(url);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(subject);
			await expect(page).toHaveURL(`${BASE}/`);
		}
	} finally {
		first.process.kill();
	}
});

test('une autre origine ne peut pas appeler l’API', async ({ page }) => {
	const app = await start();
	try {
		await page.route('https://pirate.example/', (r) =>
			r.fulfill({ contentType: 'text/html', body: '<p>x' })
		);
		await page.goto('https://pirate.example/');
		const blocked = await page.evaluate(async (base) => {
			const attempt = (init?: RequestInit) =>
				fetch(`${base}/api/status`, init).then(
					() => false,
					() => true
				);
			return [await attempt(), await attempt({ headers: { 'X-Cachet': '1' } })];
		}, BASE);
		expect(blocked).toEqual([true, true]);
	} finally {
		app.kill();
	}
});
