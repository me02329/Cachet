import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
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
			// En local, la page demande si Cachet.exe la sert.
			!/^http:\/\/127\.0\.0\.1:\d+\/api\/status$/.test(r.url()) &&
			list.push(`externe : ${r.url()}`)
	);
});
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]));

const SECTIONS = ['Authentication', 'Route', 'Links and files', 'Indicators'];
const VIEWS = ['Summary', ...SECTIONS, 'Headers'];
const pane = (page: Page, index = 0) => page.locator(`[data-pane="${index}"]`);
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Open tabs' }).locator('li');
const example = (page: Page, name: string) =>
	page
		.locator('main')
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.click();
const sample = async (page: Page, name: string) => {
	await open(page);
	await example(page, name);
};
/** Vue ou rubrique d'un panneau. */
const show = async (page: Page, name: string, index = 0) => {
	const box = pane(page, index);
	const views = box.getByRole('navigation', { name: 'Views of' });
	if (!SECTIONS.includes(name)) return views.getByRole('button', { name, exact: true }).click();
	await views.getByRole('button', { name: 'Details', exact: true }).click();
	await box
		.getByRole('navigation', { name: 'Sections of' })
		.getByRole('button', { name, exact: true })
		.click();
};
const tool = async (page: Page, name: string) => {
	await page.getByRole('button', { name: 'Tools', exact: true }).click();
	await page.getByRole('link', { name, exact: true }).click();
};
/** La page ne défile pas : ce sont les panneaux qu'il faut mesurer. */
const overflow = (page: Page) =>
	page.evaluate(() =>
		Math.max(
			document.documentElement.scrollWidth - innerWidth,
			...[...document.querySelectorAll('[data-scroller]')].map((e) => e.scrollWidth - e.clientWidth)
		)
	);

test('le résumé vient en premier, avec tout ce qui est grave', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Re: URGENT - change of bank details before tonight'
	);
	await expect(page.locator('section[aria-label=Conclusion]')).toContainText(
		'Strong signs of spoofing'
	);
	// Aucun constat élevé ne se cache dans le repli.
	const more = page.getByRole('button', { name: /^Show \d+ more findings/ });
	await expect(more).not.toContainText(/critical|high/);
	await expect(page.locator('[data-item]:visible')).toHaveCount(5);
	await more.click();
	await expect(page.locator('[data-item]:visible')).toHaveCount(14);
});

test('en-têtes : explication, ordre d’origine, texte brut', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await show(page, 'Headers');
	const explain = page.getByRole('button', { name: 'Explain Reply-To' });
	const row = page.locator('[data-field]', { has: explain });
	await expect(row).toContainText('Replies go to a free webmail address');
	await explain.click();
	await expect(row).toContainText('To check.');
	await page.getByText('Original order').click();
	await expect(page.getByText('Trust boundary')).toBeVisible();
	await page.getByText('Raw text').click();
	await expect(page.locator('pre')).toContainText('X-PHP-Originating-Script: 33:send.php');
});

test('la preuve s’ouvre à côté, reliée par un fil', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await sample(page, 'Fake supplier');
	const card = page.getByRole('complementary', { name: 'Proof' });
	const item = page.locator('[data-item=f0]');
	await expect(card).toHaveCount(0);
	await item.getByRole('button', { name: 'Authentication-Results' }).click();
	await expect(card.locator('[data-marked]')).toHaveText(/^dmarc=fail/);
	await expect(card.locator('path')).toHaveCount(1);
	await expect(item).toHaveAttribute('data-on', '');
	// La preuve est à la hauteur du constat, et le fil finit sur le passage surligné.
	const [a, b] = [(await item.boundingBox())!, (await card.boundingBox())!];
	expect(Math.abs(a.y - b.y)).toBeLessThan(3);
	const mark = (await card.locator('[data-marked]').boundingBox())!;
	const end = (await card.locator('circle').first().boundingBox())!;
	expect(end.y + 4).toBeGreaterThan(mark.y);
	expect(end.y).toBeLessThan(mark.y + mark.height);
	// Toute la ligne est cliquable ; deux en-têtes, deux fils.
	await page.getByRole('heading', { name: 'Replies go to' }).click();
	await expect(card).toContainText('From');
	await expect(card.locator('path')).toHaveCount(2);
	// Dans les détails, elle s'ouvre dessous : la page garde sa largeur et le schéma sa forme.
	await show(page, 'Route');
	const node = page.locator('[data-node="2"]');
	const before = (await node.boundingBox())!;
	await node.getByRole('button').click();
	const below = page.locator('main [data-row]');
	await expect(below).toContainText('Received');
	expect(await node.boundingBox()).toEqual(before);
	expect((await below.boundingBox())!.y).toBeGreaterThan(before.y + before.height);
	await show(page, 'Authentication');
	const spf = page.locator('[data-item=auth0]');
	const width = (await spf.boundingBox())!.width;
	await spf.locator('[data-source]').click();
	await expect(spf.locator('[data-marked]').first()).toHaveText(/^spf=pass/);
	expect((await spf.boundingBox())!.width).toBe(width);
	await expect(card).toHaveCount(0);
	await spf.getByRole('button', { name: 'See in the headers' }).first().click();
	await expect(page.getByRole('button', { name: /^Explain Authentication-Results/ })).toBeFocused();
});

test('sur petit écran, la preuve s’ouvre dessous', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await sample(page, 'Lookalike domain');
	const item = page.locator('[data-item]').first();
	await item.locator('[data-source]').click();
	await expect(item.locator('[data-row]').first()).toBeVisible();
	await expect(page.getByRole('complementary', { name: 'Proof' })).toHaveCount(0);
	await item.getByRole('button', { name: 'See in the headers' }).first().click();
	await expect(page.getByRole('button', { name: 'Explain From', exact: true })).toBeFocused();
});

test('une note en marge mène à son constat, même replié', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await show(page, 'Headers');
	await page.getByRole('button', { name: 'Wrong day of the week' }).click();
	await expect(page.locator('main [data-on]')).toContainText('Wrong day of the week');
	await expect(page.locator('main [data-on]')).toBeInViewport();
});

test('chaque onglet garde son message et sa vue', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await show(page, 'Route');
	await page.getByRole('button', { name: 'New message' }).last().click();
	await example(page, 'Forged results');
	await expect(tabs(page)).toHaveCount(2);
	await show(page, 'Headers');
	await page.getByLabel('Filter the fields').fill('received');
	await tabs(page).nth(0).getByRole('button').first().click();
	await expect(page.getByRole('heading', { name: 'Route', exact: true })).toBeInViewport();
	await expect(tabs(page).nth(0)).toContainText('Route');
	await tabs(page).nth(1).getByRole('button').first().click();
	await expect(page.getByLabel('Filter the fields')).toHaveValue('received');
	// Fermer l'onglet affiché montre son voisin ; fermer le dernier ramène à l'accueil.
	await page.getByRole('button', { name: /^Close Your/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('URGENT');
	await page.getByRole('button', { name: 'Close Re: URGENT' }).click();
	await expect(page.getByRole('heading', { name: 'Where does this email' })).toBeVisible();
	await expect(tabs(page)).toHaveCount(1);
});

test('le bouton + touche le dernier onglet', async ({ page }) => {
	await sample(page, 'Fake supplier');
	const last = (await tabs(page).last().boundingBox())!;
	const plus = (await page.getByRole('button', { name: 'New message' }).last().boundingBox())!;
	expect(Math.abs(last.x + last.width - plus.x)).toBeLessThan(2);
});

for (const width of [1024, 1366])
	test(`deux panneaux indépendants à ${width} px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await sample(page, 'Fake supplier');
		// Le même message deux fois : rien ne doit passer d'un panneau à l'autre.
		await page.getByRole('button', { name: 'Duplicate' }).click();
		await expect(pane(page, 1)).toBeVisible();
		await show(page, 'Headers', 0);
		await show(page, 'Headers', 1);
		await pane(page, 0).getByText('Raw text').click();
		await expect(pane(page, 0).locator('pre')).toBeVisible();
		await expect(pane(page, 1).locator('pre')).toHaveCount(0);
		await show(page, 'Summary', 1);
		await pane(page, 1).locator('[data-item=f0] [data-source]').click();
		await expect(pane(page, 1).locator('[data-marked]')).toBeVisible();
		await expect(pane(page, 0).locator('[data-marked]')).toHaveCount(0);
		for (const name of VIEWS) {
			await show(page, name, 1);
			await expect
				.poll(() => overflow(page), { message: name, timeout: 2000 })
				.toBeLessThanOrEqual(0);
		}
		// Fermer un panneau garde son onglet.
		await pane(page, 1).getByRole('button', { name: 'Close this pane' }).click();
		await expect(pane(page, 1)).toHaveCount(0);
		await expect(tabs(page)).toHaveCount(2);
		// Glisser un onglet sur la moitié droite.
		const from = (await tabs(page).nth(1).boundingBox())!;
		await page.mouse.move(from.x + 40, from.y + 20);
		await page.mouse.down();
		await page.mouse.move(from.x + 60, from.y + 60, { steps: 5 });
		await expect(page.getByText('Show beside')).toBeVisible();
		await page.mouse.move(width * 0.8, 300, { steps: 5 });
		await page.mouse.up();
		await expect(pane(page, 1)).toBeVisible();
		await page.setViewportSize({ width: 390, height: 800 });
		await expect(page.locator('[data-pane]')).toHaveCount(1);
	});

test('un réglage réanalyse tous les messages ouverts', async ({ page }) => {
	await sample(page, 'Normal message');
	await tool(page, 'Settings');
	await expect(page.getByText('Applied at once to the open message.')).toBeVisible();
	await page.getByLabel('Watched domains').fill('north-studlo.example');
	await page.getByLabel('Watched domains').press('Tab');
	await tabs(page).first().getByRole('button').first().click();
	await expect(page.locator('section[aria-label=Conclusion]')).not.toContainText('No notable sign');
	await page.reload();
	await tool(page, 'Settings');
	await expect(page.getByLabel('Watched domains')).toHaveValue('north-studlo.example');
});

test('plusieurs fichiers : un onglet chacun', async ({ page }) => {
	await open(page);
	await page.getByLabel('Message file').setInputFiles(
		['un', 'deux'].map((n) => ({
			name: `${n}.eml`,
			mimeType: 'message/rfc822',
			buffer: Buffer.from(`From: a@b.example\r\nSubject: ${n}\r\n\r\nx`)
		}))
	);
	await expect(tabs(page)).toHaveCount(2);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('un');
});

test('indicateurs : neutralisés ou non, CSV, JSON et texte', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await show(page, 'Indicators');
	const save = async (format: string) => {
		await page.getByRole('button', { name: 'Export the indicators' }).click();
		const waiting = page.waitForEvent('download');
		await page.getByRole('button', { name: format }).last().click();
		return readFile(await (await waiting).path(), 'utf8');
	};
	expect(await save('CSV')).toContain('203[.]0[.]113[.]45');
	await page.getByRole('checkbox', { name: 'Defang' }).uncheck();
	expect(JSON.parse(await save('JSON'))[0]).toMatchObject({ type: 'IP', value: '203.0.113.45' });
	expect(await save('Text')).toMatch(/^203\.0\.113\.45\n/);
});

test('à l’impression, le message actif sort en entier', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await page.emulateMedia({ media: 'print' });
	const [box, content] = await page
		.locator('[data-scroller]')
		.evaluate((e) => [e.clientHeight, e.scrollHeight]);
	expect(box).toBe(content);
	await expect(page.locator('[data-item]').last()).toBeVisible();
	await expect(page.getByRole('navigation', { name: 'Open tabs' })).toBeHidden();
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
	await show(page, 'Authentication');
	await expect(page.getByText('Body intact')).toBeVisible();
});

test('adresse encodée dans un lien : révélée, neutralisée', async ({ page }) => {
	const hidden = Buffer.from('https://evil.example/login').toString('base64');
	await open(page);
	await page
		.getByLabel('Paste the headers or the whole message')
		.fill(`From: a@b.example\nContent-Type: text/plain\n\nhttps://t.example/r?u=${hidden}`);
	await page.getByRole('button', { name: 'Analyse', exact: true }).click();
	await show(page, 'Links and files');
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

test('comparer : écarts surlignés, état gardé d’un onglet à l’autre', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await tool(page, 'Compare');
	// Le message qu'on lisait est déjà choisi ; on prend l'autre dans les exemples.
	await page.getByText('Try an example').click();
	await example(page, 'Normal message');
	await expect(page.getByRole('row', { name: /DMARC/ })).toContainText('fail');
	const from = page.locator('[data-diff=different]', { hasText: /^\s*From/ });
	await expect(from.locator('mark').first()).toBeVisible();
	await expect(page.locator('[data-diff=usual]', { hasText: 'Message-ID' }).first()).toBeVisible();
	await tabs(page).first().getByRole('button').first().click();
	await tool(page, 'Compare');
	await expect(from).toBeVisible();
});

test('comparer les deux messages affichés côte à côte', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 800 });
	await sample(page, 'Normal message');
	await page.getByRole('button', { name: 'New message' }).last().click();
	await example(page, 'Fake supplier');
	await page.getByRole('button', { name: 'Side by side' }).click();
	await page.getByRole('button', { name: 'Compare', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Headers face to face' })).toBeVisible();
	await expect(tabs(page)).toHaveCount(3);
	expect(await overflow(page)).toBeLessThanOrEqual(0);
	// Les deux messages sont repérés dans la barre, et nommés en haut même après défilement.
	const letters = page.locator('header [data-letter]');
	await expect(letters).toHaveText(['A', 'B']);
	await page.locator('[data-diff]').last().scrollIntoViewIfNeeded();
	const named = page.locator('[data-pair] strong');
	await expect(named.first()).toBeInViewport();
	await expect(named).toHaveText([/^Notes from Monday/, /^Re: URGENT/]);
	await tabs(page).first().getByRole('button').first().click();
	await expect(letters).toHaveCount(0);
	await tool(page, 'Compare');
	await page.setViewportSize({ width: 390, height: 800 });
	await expect.poll(() => overflow(page), { timeout: 2000 }).toBeLessThanOrEqual(0);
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
	for (const [link, title] of [
		['Compare', 'Compare'],
		['Learn', 'Make headers talk'],
		['Glossary', 'Glossary']
	] as const) {
		await tool(page, link);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
		expect(page.url()).toContain(`#/${link.toLowerCase()}`);
	}
	await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
	await expect(page.locator('main')).toBeFocused();
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Glossary');
	await page.goBack();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Make headers talk');
	// Polices et icône comprises.
	await expect
		.poll(() =>
			page.evaluate(() =>
				[...document.fonts].some(
					(f) =>
						f.family.includes('IBM Plex Sans') &&
						/^U\+0+-0*FF/i.test(f.unicodeRange) &&
						f.status === 'loaded'
				)
			)
		)
		.toBe(true);
});

test('en ligne, la page propose son propre fichier', async ({ page }) => {
	const html = await readFile(FILE);
	const server = createServer((_, r) => r.setHeader('content-type', 'text/html').end(html));
	await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
	try {
		await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/cachet/`);
		await tool(page, 'Glossary');
		await page.getByRole('button', { name: 'Tools', exact: true }).click();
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
	await page.getByRole('button', { name: 'Tools', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Glossary' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(0);
});

test('un champ mène à son entrée du lexique, à côté du message', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await show(page, 'Headers');
	await page.getByRole('button', { name: 'Explain Reply-To' }).click();
	await page.getByRole('button', { name: 'Open in the glossary' }).click();
	await expect(pane(page, 1).locator('#reply-to')).toBeInViewport();
	await expect(pane(page, 1).locator('#reply-to')).toHaveClass(/bg-low/);
	await expect(pane(page, 0).getByRole('button', { name: 'Explain Reply-To' })).toBeVisible();
});

test('aucun débordement, du téléphone au grand écran', async ({ page }) => {
	test.setTimeout(60_000);
	const check = async (where: string) => {
		for (const width of [320, 390, 768, 1024, 1366, 1920]) {
			await page.setViewportSize({ width, height: 800 });
			// WebKit garde l'ancienne largeur le temps d'une image : seul un débordement durable compte.
			await expect
				.poll(() => overflow(page), {
					message: `${where}, ${width} px`,
					timeout: 2000
				})
				.toBeLessThanOrEqual(0);
		}
	};
	for (const path of ['/', '/compare', '/glossary', '/learn', '/settings']) {
		await open(page, path);
		await page.getByRole('heading', { level: 1 }).waitFor();
		await check(path);
	}
	for (const name of ['Fake supplier', 'Microsoft 365']) {
		await sample(page, name);
		for (const tab of VIEWS) {
			await show(page, tab);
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
	for (const path of ['/', '/compare', '/glossary', '/learn', '/settings']) {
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
			await show(page, tab);
			await french(`${name}, ${tab}`);
		}
	}
});

test('passer au français garde le message ouvert et le choix', async ({ page }) => {
	await sample(page, 'Fake supplier');
	await page.getByRole('button', { name: 'Interface language' }).click();
	await page.getByRole('button', { name: 'Français' }).click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page.locator('section[aria-label=Conclusion]')).toContainText(
		"Signes forts d'usurpation"
	);
	await expect(page.getByRole('heading', { name: 'DMARC en échec' })).toBeVisible();
	await page.setViewportSize({ width: 320, height: 800 });
	const nav = page.getByRole('navigation', { name: 'Vues de' });
	for (const name of ['Détails', 'En-têtes', 'Résumé']) {
		await nav.getByRole('button', { name }).click();
		await expect
			.poll(() => overflow(page), { message: name, timeout: 2000 })
			.toBeLessThanOrEqual(0);
	}
	await page.reload();
	await expect(
		page.getByRole('heading', { name: "D'où vient vraiment ce courriel ?" })
	).toBeVisible();
	await page.getByRole('button', { name: "Langue de l'interface" }).click();
	await page.getByRole('button', { name: 'English' }).click();
	await expect(
		page.getByRole('heading', { name: 'Where does this email really come from?' })
	).toBeVisible();
});

test('bandeau : objet entier au second clic, thème', async ({ page }) => {
	await sample(page, 'Fake supplier');
	const tab = tabs(page).first();
	const title = tab.getByRole('button').first();
	const short = (await tab.boundingBox())!.width;
	await title.click();
	await expect.poll(async () => (await tab.boundingBox())!.width).toBeGreaterThan(short + 50);
	const cut = tab.locator('.line-clamp-2');
	expect(await cut.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
	await title.click();
	await expect.poll(async () => (await tab.boundingBox())!.width).toBe(short);
	await page.getByRole('button', { name: 'Theme', exact: true }).click();
	await page.getByRole('button', { name: 'Sepia' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');
});

test('les onglets se réordonnent, à la souris et au clavier', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 800 });
	await sample(page, 'Normal message');
	for (const name of ['Newsletter', 'Mailing list']) {
		await page.getByRole('button', { name: 'New message' }).last().click();
		await example(page, name);
	}
	const order = () => tabs(page).evaluateAll((l) => l.map((e) => e.getAttribute('data-tab')));
	const [a, b, c] = await order();
	const from = (await tabs(page).nth(2).boundingBox())!;
	const to = (await tabs(page).nth(0).boundingBox())!;
	await page.mouse.move(from.x + 60, from.y + 20);
	await page.mouse.down();
	await page.mouse.move(from.x + 40, from.y + 20, { steps: 3 });
	await page.waitForTimeout(50);
	await page.mouse.move(to.x + 30, to.y + 20, { steps: 12 });
	await page.mouse.up();
	await expect.poll(order).toEqual([c, a, b]);
	await expect(page.getByText('Show beside')).toHaveCount(0);
	// Le message affiché n'a pas changé.
	await expect(tabs(page).first().locator('[aria-current]')).toHaveCount(1);
	const first = tabs(page).first().getByRole('button').first();
	await first.focus();
	await page.keyboard.press('Control+Shift+ArrowRight');
	await expect.poll(order).toEqual([a, c, b]);
	await expect(page.locator(`[data-tab="${c}"] button`).first()).toBeFocused();
	// Côte à côte, les panneaux suivent l'ordre de la barre.
	await page.getByRole('button', { name: 'Side by side' }).click();
	const left = await pane(page, 0).getByRole('heading', { level: 1 }).textContent();
	await page.locator(`[data-tab="${c}"] button`).first().focus();
	await page.keyboard.press('Control+Shift+ArrowRight');
	await expect.poll(order).toEqual([a, b, c]);
	await expect(pane(page, 1).getByRole('heading', { level: 1 })).toHaveText(left!);
});

test('apprendre : le parcours, puis les exercices jusqu’au score', async ({ page }) => {
	await open(page, '/learn');
	for (let i = 1; i < 6; i++) {
		await expect(page.locator(`[data-step="${i}"]`)).toBeVisible();
		await page.getByRole('button', { name: 'Next question' }).click();
	}
	await page.getByRole('button', { name: 'Practise now' }).click();
	const answers = ['Legitimate', 'Legitimate', 'Genuine domain, but a trap', 'Legitimate', 'Fake'];
	for (const [i, answer] of answers.entries()) {
		await page.getByRole('button', { name: answer, exact: true }).click();
		await expect(page.getByText(i ? 'Well spotted.' : 'The answer: Fake.')).toBeVisible();
		await page.getByRole('button', { name: i < 4 ? 'Next message' : 'See my score' }).click();
	}
	await expect(page.getByText('4/5')).toBeVisible();
	await page.getByRole('button', { name: 'Exercise 1' }).click();
	await page.getByRole('button', { name: 'Open this message in Cachet' }).click();
	await expect(page.locator('section[aria-label=Conclusion]')).toContainText('Strong signs');
});

test.describe('DNS à la demande', () => {
	const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const body = 'Bonjour\r\n';
	const bh = createHash('sha256').update(body).digest('base64');
	const dkim = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=a.example; s=k; h=from; bh=${bh}; b=`;
	const b = createSign('sha256')
		.update(`from:ana@a.example\r\ndkim-signature:${dkim}`)
		.sign(privateKey, 'base64');
	const key = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
	const RECORDS: Record<string, string> = {
		'TXT k._domainkey.a.example': `"v=DKIM1; k=rsa; p=${key.slice(0, 200)}" "${key.slice(200)}"`,
		'TXT _dmarc.a.example': '"v=DMARC1; p=reject"',
		'MX a.example': '10 mx.a.example.'
	};
	const CODES: Record<string, number> = { A: 1, PTR: 12, MX: 15, TXT: 16, AAAA: 28 };
	/** Ouvre le message signé ; `reply` tient lieu de service DNS. Rend les noms demandés. */
	const prepare = async (page: Page, reply: (name: string) => number | 'abort' = () => 0) => {
		const asked: string[] = [];
		await page.context().route(/^https:\/\/(cloudflare-dns\.com|dns\.google)\//, async (route) => {
			const q = new URL(route.request().url()).searchParams;
			const [name, type] = [q.get('name')!, q.get('type')!];
			asked.push(`${new URL(route.request().url()).host} ${type} ${name}`);
			const status = reply(name);
			if (status === 'abort') return route.abort('internetdisconnected');
			const data = RECORDS[`${type} ${name}`];
			await route.fulfill({
				headers: { 'access-control-allow-origin': '*' },
				json: {
					Status: status || (data ? 0 : 3),
					Answer: data && !status ? [{ type: CODES[type], data }] : undefined
				}
			});
		});
		await open(page);
		await page.getByLabel('Message file').setInputFiles({
			name: 'm.eml',
			mimeType: 'message/rfc822',
			buffer: Buffer.from(`DKIM-Signature: ${dkim}${b}\r\nFrom: ana@a.example\r\n\r\n${body}`)
		});
		await show(page, 'Authentication');
		return asked;
	};
	const check = (page: Page) => page.getByRole('button', { name: 'Check in the DNS' }).click();
	/** Ces requêtes sont voulues ici, et les navigateurs signalent les échecs en console. */
	test.afterEach(({ page }) => {
		const rest = problems
			.get(page)!
			.filter((x) => !/cloudflare-dns|dns\.google|ERR_|Failed to load/.test(x));
		problems.set(page, rest);
	});

	test('rien ne part avant le clic, puis la signature est vérifiée', async ({ page }) => {
		const asked = await prepare(page);
		await page.waitForTimeout(300);
		expect(asked).toEqual([]);
		await check(page);
		await expect(page.getByText('Valid signature')).toBeVisible();
		await expect(page.getByText('v=DMARC1; p=reject')).toBeVisible();
		await expect(page.getByText('Yes, a.example publishes mail servers.')).toBeVisible();
		await expect(page.locator('[data-dns-error]')).toHaveCount(0);
		// Que des noms de domaine : ni adresse, ni objet, ni contenu.
		for (const x of asked)
			expect(x).toMatch(
				/^cloudflare-dns\.com (TXT|MX|A|AAAA) ([\w.-]*a\.example|_dmarc\.example)$/
			);
	});

	test('IP source : nom confirmé, opérateur, rapport au domaine', async ({ page }) => {
		Object.assign(RECORDS, {
			'PTR 25.2.0.192.in-addr.arpa': 'smtp.north-studio.example.',
			'A smtp.north-studio.example': '192.0.2.25',
			'TXT 25.2.0.192.origin.asn.cymru.com': '"64500 | 192.0.2.0/24 | FR | ripencc | 2020-01-01"',
			'TXT AS64500.asn.cymru.com': '"64500 | FR | ripencc | 2020-01-01 | STUDIO-HOSTING, FR"'
		});
		await prepare(page);
		await sample(page, 'Normal message');
		await show(page, 'Authentication');
		await check(page);
		const box = page.locator('[data-source-ip]');
		await expect(box).toContainText('smtp.north-studio.example, confirmed.');
		await expect(box).toContainText('STUDIO-HOSTING, FR');
		await expect(box).toContainText('is in the domain of the sender');
	});

	test('service injoignable : c’est dit, sans faux résultat', async ({ page }) => {
		await prepare(page, () => 'abort');
		await check(page);
		const error = page.locator('[data-dns-error]');
		await expect(error).toContainText('could not be done');
		await expect(error).toContainText('Cloudflare cannot be reached');
		await expect(page.getByText('does not protect its name')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Check in the DNS' })).toBeEnabled();
	});

	test('poste hors ligne : c’est dit', async ({ page, context }) => {
		await prepare(page, () => 'abort');
		await context.setOffline(true);
		await check(page);
		await expect(page.locator('[data-dns-error]')).toContainText(
			/not connected to the internet|cannot be reached/
		);
		await context.setOffline(false);
	});

	test('panne partielle : le reste est gardé, la panne n’est pas une absence', async ({ page }) => {
		await prepare(page, (name) => (name.startsWith('_dmarc') ? 2 : 0));
		await check(page);
		await expect(page.getByText('Valid signature')).toBeVisible();
		await expect(page.locator('[data-dns-error]')).toContainText('Part of the DNS check');
		await expect(page.getByText('does not protect its name')).toHaveCount(0);
	});

	test('les résultats restent quand on change de vue ou d’onglet, même en cours', async ({
		page
	}) => {
		let release = () => {};
		const gate = new Promise<void>((r) => (release = r));
		const asked = await prepare(page);
		await page.context().route(/^https:\/\/cloudflare-dns\.com\//, async (route) => {
			await gate;
			await route.fallback();
		});
		await check(page);
		await expect(page.getByRole('button', { name: 'Checking…' })).toBeDisabled();
		await show(page, 'Headers');
		release();
		await expect.poll(() => asked.length).toBeGreaterThan(2);
		await show(page, 'Authentication');
		await expect(page.getByText('Valid signature')).toBeVisible();
		const count = asked.length;
		await show(page, 'Headers');
		await show(page, 'Authentication');
		await expect(page.getByText('Valid signature')).toBeVisible();
		await tool(page, 'Settings');
		await tabs(page).first().getByRole('button').first().click();
		await expect(page.getByText('Valid signature')).toBeVisible();
		expect(asked).toHaveLength(count);
	});

	test('le DNS choisi à côté du bouton est utilisé et retenu', async ({ page }) => {
		const asked = await prepare(page);
		const choice = page.getByRole('combobox', { name: 'DNS to ask' });
		await expect(choice).toHaveValue('cloudflare');
		await choice.selectOption('google');
		await check(page);
		await expect(page.getByText('Valid signature')).toBeVisible();
		expect(asked.length).toBeGreaterThan(0);
		for (const x of asked) expect(x).toMatch(/^dns\.google /);
		await tool(page, 'Settings');
		await expect(page.getByRole('combobox', { name: 'Service asked' })).toHaveValue('google');
	});
});

test('signature PGP signalée, message joint ouvert dans un onglet, mbox découpée', async ({
	page
}) => {
	await open(page);
	const paste = page.getByLabel('Paste the headers or the whole message');
	await paste.fill(
		'From: a@b.example\nSubject: chiffre\nContent-Type: text/plain\n\n-----BEGIN PGP MESSAGE-----\n\nhQEMA0aaaaaaaaaa\n=abcd\n-----END PGP MESSAGE-----\n'
	);
	await page.getByRole('button', { name: 'Analyse', exact: true }).click();
	await show(page, 'Links and files');
	await expect(page.locator('[data-protection]').first()).toContainText('PGP');
	const file = (name: string, text: string) => ({
		name,
		mimeType: 'text/plain',
		buffer: Buffer.from(text)
	});
	await open(page);
	await page
		.getByLabel('Message file')
		.setInputFiles(
			file(
				'transfert.eml',
				'From: a@b.example\r\nSubject: dehors\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=x\r\n\r\n--x\r\nContent-Type: message/rfc822\r\n\r\nFrom: c@d.example\r\nSubject: dedans\r\n\r\ntexte\r\n--x--\r\n'
			)
		);
	await show(page, 'Links and files');
	await page.getByRole('button', { name: 'Analyse it in a tab' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('dedans');
	await open(page);
	await page
		.getByLabel('Message file')
		.setInputFiles(
			file(
				'boite.mbox',
				[1, 2, 3]
					.map(
						(n) =>
							`From a@b.example Thu Dec 17 10:00:0${n} 2026\nFrom: a@b.example\nSubject: n${n}\n\ntexte\n\n`
					)
					.join('')
			)
		);
	await expect(tabs(page)).toHaveCount(3);
});

for (const theme of ['clair', 'sombre', 'sepia', 'contraste'])
	test(`accessibilité et largeur 320 px, thème ${theme}`, async ({ page, browserName }) => {
		test.skip(browserName !== 'chromium', 'Un seul moteur suffit pour axe.');
		test.setTimeout(90_000);
		await open(page, '/settings');
		await page.getByRole('combobox', { name: 'Theme' }).selectOption(theme);
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
		await page.setViewportSize({ width: 320, height: 800 });
		const check = async (where: string) => {
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(violations.map((v) => `${where} : ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
			expect(await overflow(page), where).toBeLessThanOrEqual(0);
		};
		for (const path of ['/', '/compare', '/glossary', '/learn', '/settings']) {
			await open(page, path);
			await check(path);
		}
		await page.setViewportSize({ width: 1366, height: 900 });
		await sample(page, 'Fake supplier');
		for (const tab of VIEWS) {
			await show(page, tab);
			await check(`grand écran, ${tab}`);
		}
		await show(page, 'Summary');
		await page.locator('[data-item=f0] [data-source]').click();
		await page.getByRole('button', { name: 'Tools', exact: true }).click();
		await check('grand écran, preuve et menu ouverts');
		await page.getByRole('link', { name: 'Glossary' }).click();
		await page.getByRole('button', { name: 'Side by side' }).click();
		await check('deux panneaux');
		await sample(page, 'Fake supplier');
		await tool(page, 'Compare');
		await page.getByText('Try an example').click();
		await example(page, 'Normal message');
		await expect(page.locator('[data-pair]')).toBeVisible();
		await check('comparaison');
		await page.setViewportSize({ width: 320, height: 800 });
		for (const name of ['Fake supplier', 'Microsoft 365']) {
			await sample(page, name);
			for (const tab of VIEWS) {
				await show(page, tab);
				await check(`${name}, ${tab}`);
				if (tab !== 'Headers') continue;
				await page.getByText('Original order').click();
				await check(`${name}, ordre d'origine`);
			}
		}
	});
