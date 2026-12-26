import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

/** Cachet.exe, facultatif : `scripts/build.ps1 -Exe` d'abord. */
const EXE = process.env.CACHET_EXE ?? '../dist/Cachet.exe';
const PORT = 47991;
const BASE = `http://127.0.0.1:${PORT}`;
const HEADERS = { 'X-Cachet': '1' };

test.describe.configure({ mode: 'serial' });
test.skip(process.platform !== 'win32' || !existsSync(EXE), 'Pas d’exécutable à tester.');

async function start(...args: string[]): Promise<{ app: ChildProcess; url: string }> {
	const app = spawn(EXE, ['--no-open', '--port', String(PORT), ...args]);
	// Première ligne écrite par `--no-open` : l'adresse que le navigateur aurait ouverte.
	const [chunk] = (await once(app.stdout!, 'data')) as [Buffer];
	return { app, url: chunk.toString().trim() };
}

test('même page, DNS du poste, panne expliquée, puis arrêt', async ({ page }) => {
	const { app, url } = await start();
	try {
		const asked: string[] = [];
		let broken = false;
		await page.route('**/api/dns?*', (r) => {
			asked.push(r.request().url());
			return broken ? r.fulfill({ status: 502 }) : r.fulfill({ json: { records: [] } });
		});
		page.on('request', (r) =>
			expect(r.url()).toMatch(/^(http:\/\/127\.0\.0\.1:47991\/|data:|blob:)/)
		);
		await page.goto(url);
		await page
			.locator('main')
			.getByRole('button', { name: /^Fake supplier/ })
			.click();
		await page.getByRole('button', { name: 'Details', exact: true }).click();
		await expect(page.getByRole('combobox', { name: 'DNS to ask' })).toHaveValue('local');
		const check = page.getByRole('button', { name: 'Check in the DNS' });
		await check.click();
		await expect(page.getByText('Answers from the DNS of this computer')).toBeVisible();
		expect(asked.length).toBeGreaterThan(0);
		broken = true;
		await check.click();
		await expect(page.locator('[data-dns-error]')).toContainText('no internet connection');
		const done = once(app, 'exit');
		await page.getByRole('button', { name: 'Tools', exact: true }).click();
		await page.getByRole('button', { name: 'Quit Cachet' }).click();
		await expect(page.getByText('Cachet.exe is stopped')).toBeVisible();
		await done;
		await expect(page.getByRole('heading', { level: 1 })).toContainText('URGENT');
	} finally {
		app.kill();
	}
});

test('fichier glissé sur l’exécutable, au premier et au second lancement', async ({
	page
}, info) => {
	const launch = async (subject: string) => {
		const file = info.outputPath(`reçu ${subject}.eml`);
		await writeFile(file, `From: a@b.example\r\nSubject: ${subject}\r\n\r\ncorps`);
		return start(file);
	};
	const first = await launch('premier');
	try {
		for (const [subject, url] of [
			['premier', first.url],
			['second', (await launch('second')).url]
		] as const) {
			await page.goto(url);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(subject);
			expect(page.url()).not.toContain('ouvrir');
		}
		await page.reload();
		await expect(page.getByRole('alert')).toHaveCount(0);
	} finally {
		first.app.kill();
	}
});

test('une autre origine ne peut pas appeler l’API', async ({ page }) => {
	const { app } = await start();
	try {
		expect((await fetch(`${BASE}/api/status`, { headers: HEADERS })).ok).toBe(true);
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
