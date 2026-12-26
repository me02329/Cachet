import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Toute erreur de console (CSP comprise) ou requête externe fait échouer le test. */
const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, baseURL }) => {
	const list: string[] = [];
	problems.set(page, list);
	page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
	page.on('pageerror', (e) => list.push(e.message));
	page.on(
		'request',
		(r) =>
			!r.url().startsWith(baseURL!) &&
			!/^(data|blob):/.test(r.url()) &&
			list.push(`externe : ${r.url()}`)
	);
});
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]));

const VIEWS = ['Headers', 'Findings', 'Authentication', 'Route', 'Links and files', 'Indicators'];
const sample = async (page: Page, name: string) => {
	await page.goto('/');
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
	await page.goto('/');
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
	const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const body = 'Bonjour\r\n';
	const bh = createHash('sha256').update(body).digest('base64');
	const dkim = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=a.example; s=k; h=from; bh=${bh}; b=`;
	const b = sign(
		'sha256',
		Buffer.from(`from:ana@a.example\r\ndkim-signature:${dkim}`),
		privateKey
	).toString('base64');
	const record = `v=DKIM1; p=${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}`;
	await page.route('**/api/dns?*', (r) => {
		const q = new URL(r.request().url()).searchParams;
		return r.fulfill({
			json: { records: q.get('name') === 'k._domainkey.a.example' ? [record] : [] }
		});
	});
	await page.goto('/');
	await page.getByLabel('Message file').setInputFiles({
		name: 'm.eml',
		mimeType: 'message/rfc822',
		buffer: Buffer.from(`DKIM-Signature: ${dkim}${b}\r\nFrom: ana@a.example\r\n\r\n${body}`)
	});
	await view(page, 'Authentication').click();
	await expect(page.getByText('Body intact')).toBeVisible();
	await page.getByRole('button', { name: 'Query DNS' }).click();
	await expect(page.getByText('Valid signature')).toBeVisible();
	await expect(page.getByText('Headers and body checked on this computer')).toBeVisible();
});

test('page web entière collée : les en-têtes sont retrouvés', async ({ page }) => {
	await page.goto('/');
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
	await page.goto('/compare');
	await page.getByText('Try an example').first().click();
	await page.getByRole('button', { name: 'Normal message' }).first().click();
	await page.getByText('Try an example').click();
	await page.getByRole('button', { name: 'Fake supplier' }).click();
	await expect(page.getByRole('row', { name: /DMARC/ })).toContainText('fail');
});

test('lexique : recherche et lien direct', async ({ page }) => {
	await page.goto('/glossary#reply-to');
	await expect(page.locator('#reply-to')).toBeInViewport();
	await page.getByLabel('Search the glossary').fill('homograph');
	await expect(page.getByText('Homograph domain')).toBeVisible();
});

test('simulateur DMARC', async ({ page }) => {
	await page.goto('/learn');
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
			const text = [document.title, document.body.textContent, ...attrs].join('\n');
			return text
				.replace('Français', '')
				.match(/.{0,30}(?:[àâçèéêëîôùû«»]|\b(?:le|les|des|une|est|dans|avec|pour)\b).{0,30}/gi);
		});
		expect(found, where).toBeNull();
	};
	// Firefox signale une erreur si l'on quitte la page pendant la première mise en cache.
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
	for (const path of ['/', '/compare', '/glossary', '/learn']) {
		await page.goto(path);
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
		await page.goto('/');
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
			await page.goto(path);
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
