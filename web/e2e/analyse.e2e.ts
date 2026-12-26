import { createHash } from 'node:crypto';
import { copyFile, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const FILE = process.env.CACHET_HTML ?? '../dist/Cachet.html';
const URL_ = pathToFileURL(FILE).href;
/** Changer seulement le # ne recharge pas la page : on repart d'une page vide. */
const open = async (page: Page, route = '/', file = URL_) => {
	await page.goto('about:blank');
	await page.goto(`${file}#${route}`);
};

/** Toute erreur de console (CSP comprise) ou requête externe fait échouer le test. */
const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
	const list: string[] = [];
	problems.set(page, list);
	page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
	page.on('pageerror', (e) => list.push(e.message));
	page.on(
		'request',
		(r) =>
			!/^(data|blob|about):/.test(r.url()) &&
			!/^file:.*\.html(#|$)/.test(r.url()) &&
			!/^http:\/\/127\.0\.0\.1:\d+\/cachet\/(Cachet\.html)?(#|$)/.test(r.url()) &&
			list.push(`externe : ${r.url()}`)
	);
});
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]));

const VIEWS = ['Headers', 'Findings', 'Authentication', 'Route', 'Links and files', 'Indicators'];
const sample = async (page: Page, name: string) => {
	await open(page);
	await page.getByText('Try an example').click();
	await page.getByRole('button', { name }).click();
};
const view = (page: Page, name: string) =>
	page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name });

test('les en-têtes mis en forme apparaissent en premier', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await expect(view(page, 'Headers')).toHaveAttribute('aria-current', 'true');
	await expect(page.getByText('Strong signs of spoofing')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Re: URGENT - change of bank details before tonight'
	);
	const row = page.locator('dl > div', {
		has: page.getByRole('button', { name: 'Explain Reply-To' })
	});
	await expect(row).toContainText('Replies go to a free webmail address');
	await row.hover();
	await row.getByRole('button', { name: 'Explain Reply-To' }).click();
	await expect(row).toContainText('To check.');
	await page.getByText('Original order').click();
	await expect(page.getByText('Trust boundary')).toBeVisible();
	await page.getByText('Raw text').click();
	await expect(page.locator('pre')).toContainText('X-PHP-Originating-Script: 33:send.php');
});

test('chaque résultat est relié par un fil à son en-tête', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 900 });
	await sample(page, 'Fake supplier');
	await view(page, 'Findings').click();
	const pane = page.getByRole('region', { name: 'Original headers' });
	const linked = pane.locator('.bg-accent-soft');
	const threads = page.locator('svg.fixed path');
	// Un premier fil est tiré d'emblée : DMARC en échec.
	await expect(linked).toContainText('dmarc=fail');
	await expect(pane.locator('[data-marked]')).toHaveText(/^dmarc=fail/);
	await expect(threads).toHaveCount(1);
	await page.getByRole('heading', { name: 'Replies go to' }).hover();
	await expect(linked).toHaveCount(2);
	await expect(linked.first()).toContainText('From');
	await expect(threads).toHaveCount(2);
	// Le fil aboutit au bord de la colonne des en-têtes, à la hauteur de la ligne.
	const row = (await linked.last().boundingBox())!;
	const end = (await page.locator('svg.fixed circle').nth(1).boundingBox())!;
	expect(end.y).toBeGreaterThan(row.y - 8);
	expect(end.y).toBeLessThan(row.y + row.height);
	// Dans l'autre sens : un en-tête désigne ce qui en découle.
	await pane.getByText('X-Mailer').hover();
	await expect(page.locator('main [data-on]')).toContainText('software library');
	// Le passage exact est marqué.
	await view(page, 'Authentication').click();
	await page.getByRole('row', { name: /^SPF/ }).hover();
	await expect(pane.locator('[data-marked]')).toHaveText(/^spf=pass/);
});

test('sur petit écran, la source ouvre le champ', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 900 });
	await sample(page, 'Lookalike domain');
	await view(page, 'Findings').click();
	await page.locator('main').getByRole('button', { name: 'From' }).first().click();
	await expect(page.getByRole('button', { name: 'Explain From', exact: true })).toBeFocused();
});

test('un constat en marge mène à son explication', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await page.getByRole('button', { name: 'Wrong day of the week' }).click();
	await expect(page.locator('main [data-on]')).toContainText('Wrong day of the week');
	await expect(page.locator('main [data-on]')).toBeInViewport();
	await page.getByRole('link', { name: 'Glossary', exact: true }).click();
	await view(page, 'Route').click();
	await expect(page.getByText('3 servers crossed')).toBeVisible();
	await page.getByRole('link', { name: 'New message' }).click();
	await expect(page.getByLabel('Paste the headers or the whole message')).toBeEmpty();
});

test('texte collé : contenu hostile affiché tel quel, saisie invalide expliquée', async ({
	page
}) => {
	await open(page);
	const box = page.getByLabel('Paste the headers or the whole message');
	await box.fill('bonjour');
	await page.getByRole('button', { name: 'Analyse', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('No field recognised');
	await box.fill(
		'From: <img src=x onerror=alert(1)> <a@b.example>\nSubject: <script>alert(1)</script>'
	);
	await box.press('Control+Enter');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('<script>alert(1)</script>');
	await expect(page.locator('main img')).toHaveCount(0);
});

test('fichier .eml signé : intégrité du corps vérifiée sur place', async ({ page }) => {
	const body = 'Bonjour\r\n';
	const bh = createHash('sha256').update(body).digest('base64');
	const dkim = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=a.example; s=k; h=from; bh=${bh}; b=`;
	await open(page);
	await page.getByLabel('Message file').setInputFiles({
		name: 'm.eml',
		mimeType: 'message/rfc822',
		buffer: Buffer.from(`DKIM-Signature: ${dkim}AAAA\r\nFrom: ana@a.example\r\n\r\n${body}`)
	});
	await view(page, 'Authentication').click();
	await expect(page.getByText('Body intact')).toBeVisible();
});

test('adresse encodée dans un lien : révélée, neutralisée', async ({ page }) => {
	const hidden = Buffer.from('https://evil.example/login').toString('base64');
	await open(page);
	await page
		.getByLabel('Paste the headers or the whole message')
		.fill(`From: a@b.example\nContent-Type: text/plain\n\nhttps://t.example/r?u=${hidden}`);
	await page.getByRole('button', { name: 'Analyse', exact: true }).click();
	await view(page, 'Links and files').click();
	await expect(page.getByText('Encoded address inside:')).toContainText(
		'hxxps://evil[.]example/login'
	);
});

test('page web entière collée : les en-têtes sont retrouvés', async ({ page }) => {
	await open(page);
	await page
		.getByLabel('Paste the headers or the whole message')
		.fill(
			'Skip to content\nAll gists\n\nemail.txt\n   \nReceived: from b.example\nby a.example\nFrom: a@b.example\nSubject: Trouvé\n\ncorps\nComment'
		);
	await page.getByRole('button', { name: 'Analyse', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trouvé');
	await expect(page.getByText('3 lines skipped before the headers.')).toBeVisible();
});

test('comparer deux messages', async ({ page }) => {
	await open(page, '/compare');
	await page.getByText('Try an example').first().click();
	await page.getByRole('button', { name: 'Normal message' }).first().click();
	await page.getByText('Try an example').click();
	await page.getByRole('button', { name: 'Fake supplier' }).click();
	await expect(page.getByRole('row', { name: /DMARC/ })).toContainText('fail');
});

test('lexique : recherche et lien direct', async ({ page }) => {
	await open(page, '/glossary#reply-to');
	await expect(page.locator('#reply-to')).toBeInViewport();
	await page.getByLabel('Search the glossary').fill('homograph');
	await expect(page.getByText('Homograph domain')).toBeVisible();
});

test('le fichier seul, déplacé ailleurs, suffit', async ({ page, context }, info) => {
	const copy = info.outputPath('Mes outils été #1.html');
	await copyFile(FILE, copy);
	await context.setOffline(true);
	await open(page, '/', pathToFileURL(copy).href);
	const nav = page.getByRole('navigation', { name: 'Main' });
	for (const [link, title] of [
		['Compare', 'Compare'],
		['Learn', ''],
		['Glossary', 'Glossary']
	] as const) {
		await nav.getByRole('link', { name: link, exact: true }).click();
		await expect(nav.getByRole('link', { name: link, exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
	}
	await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
	await expect(page.locator('main')).toBeFocused();
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Glossary');
	await page.goBack();
	await expect(nav.getByRole('link', { name: 'Learn' })).toHaveAttribute('aria-current', 'page');
	// Polices et icône comprises.
	expect(await page.evaluate(() => document.fonts.check('16px "IBM Plex Sans Variable"'))).toBe(
		true
	);
});

test('en ligne, la page propose son propre fichier', async ({ page }) => {
	const html = await readFile(FILE);
	const server = createServer((_, r) => r.setHeader('content-type', 'text/html').end(html));
	await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
	try {
		await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/cachet/`);
		await page.getByRole('link', { name: 'Glossary', exact: true }).click();
		const waiting = page.waitForEvent('download');
		await page.getByRole('link', { name: 'Download' }).click();
		const file = await waiting;
		expect(file.suggestedFilename()).toBe('Cachet.html');
		expect((await readFile(await file.path())).equals(html)).toBe(true);
	} finally {
		server.closeAllConnections();
		server.close();
	}
	// Le fichier local n'a rien à télécharger.
	await open(page);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(0);
});

test('un champ mène à son entrée du lexique', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await page.getByRole('button', { name: 'Explain Reply-To' }).click();
	await page.locator('main').getByRole('link', { name: 'Glossary' }).click();
	await expect(page.locator('#reply-to')).toBeInViewport();
	await expect(page.locator('#reply-to')).toHaveClass(/bg-low/);
	// Le message est resté ouvert.
	await view(page, 'Findings').click();
	await expect(page.getByText('Strong signs of spoofing', { exact: true })).toBeVisible();
});

test('aucun débordement, du téléphone au grand écran', async ({ page }) => {
	test.setTimeout(60_000);
	const check = async (where: string) => {
		for (const width of [320, 390, 768, 1024, 1366, 1920]) {
			await page.setViewportSize({ width, height: 800 });
			// WebKit garde l'ancienne largeur le temps d'une image : seul un débordement durable compte.
			await expect
				.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
					message: `${where}, ${width} px`,
					timeout: 2000
				})
				.toBeLessThanOrEqual(0);
		}
	};
	for (const path of ['/', '/compare', '/glossary', '/learn']) {
		await open(page, path);
		await page.getByRole('heading', { level: 1 }).waitFor();
		await check(path);
	}
	// Une liste native garde un fond clair dans Safari : texte clair illisible.
	await expect(page.getByLabel('Theme')).toHaveCSS('appearance', 'none');
	for (const name of ['Fake supplier', 'Microsoft 365']) {
		await sample(page, name);
		for (const tab of VIEWS) {
			await view(page, tab).click();
			await check(`${name}, ${tab}`);
		}
	}
});

test('simulateur DMARC', async ({ page }) => {
	await open(page, '/learn');
	await page.getByLabel('SPF domain').fill('autre.com');
	await expect(page.getByText('The server is asked to reject the message.')).toBeVisible();
});

test('en anglais, aucun texte français dans aucune vue', async ({ page }) => {
	test.setTimeout(60_000);
	const french = async (where: string) => {
		const found = await page.evaluate(() => {
			const attrs = [...document.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap(
				(e) => ['aria-label', 'title', 'placeholder'].map((n) => e.getAttribute(n) ?? '')
			);
			// Le code de l'application est dans la page, avec ses textes français.
			const body = document.body.cloneNode(true) as HTMLElement;
			body.querySelectorAll('script').forEach((s) => s.remove());
			const text = [document.title, body.textContent, ...attrs].join('\n');
			return text
				.replace('Français', '')
				.match(/.{0,30}(?:[àâçèéêëîôùû«»]|\b(?:le|les|des|une|est|dans|avec|pour)\b).{0,30}/gi);
		});
		expect(found, where).toBeNull();
	};
	for (const path of ['/', '/compare', '/glossary', '/learn']) {
		await open(page, path);
		await page.getByRole('heading', { level: 1 }).waitFor();
		await french(path);
	}
	for (const name of [
		'Normal message',
		'Fake supplier',
		'Lookalike domain',
		'Newsletter',
		'Mailing list',
		'Forged results',
		'Microsoft 365'
	]) {
		await sample(page, name);
		for (const tab of VIEWS) {
			await view(page, tab).click();
			await french(`${name}, ${tab}`);
		}
	}
});

test('passer au français garde le message ouvert et le choix', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await view(page, 'Findings').click();
	await page.getByLabel('Language').selectOption('fr');
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page.getByText("Signes forts d'usurpation")).toBeVisible();
	await expect(page.getByRole('heading', { name: 'DMARC en échec' })).toBeVisible();
	await page.setViewportSize({ width: 320, height: 800 });
	const nav = page.getByRole('navigation', { name: 'Principale' });
	for (const tab of ['En-têtes', 'Constats', 'Authentification', 'Trajet', 'Indicateurs']) {
		await nav.getByRole('button', { name: tab }).click();
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
			tab
		).toBeLessThanOrEqual(0);
	}
	await page.reload();
	await expect(
		page.getByRole('heading', { name: "Coller les en-têtes d'un courriel" })
	).toBeVisible();
	await page.getByLabel('Langue').selectOption('en');
	await expect(page.getByRole('heading', { name: 'Paste email headers' })).toBeVisible();
});

for (const theme of ['clair', 'sombre', 'sepia', 'contraste'])
	test(`accessibilité et largeur 320 px, thème ${theme}`, async ({ page, browserName }) => {
		test.skip(browserName !== 'chromium', 'Un seul moteur suffit pour axe.');
		test.setTimeout(90_000);
		await open(page);
		await page.getByLabel('Theme').selectOption(theme);
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
		await page.setViewportSize({ width: 320, height: 800 });
		const check = async (where: string) => {
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(violations.map((v) => `${where} : ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
				where
			).toBeLessThanOrEqual(0);
		};
		for (const path of ['/', '/compare', '/glossary', '/learn']) {
			await open(page, path);
			await check(path);
		}
		await page.setViewportSize({ width: 1366, height: 900 });
		await sample(page, 'Fake supplier');
		for (const tab of VIEWS) {
			await view(page, tab).click();
			await check(`grand écran, ${tab}`);
		}
		await page.setViewportSize({ width: 320, height: 800 });
		for (const name of ['Fake supplier', 'Microsoft 365']) {
			await sample(page, name);
			for (const tab of VIEWS) {
				await view(page, tab).click();
				await check(`${name}, ${tab}`);
				if (tab !== 'Headers') continue;
				await page.getByText('Original order').click();
				await check(`${name}, ordre d'origine`);
			}
		}
	});
