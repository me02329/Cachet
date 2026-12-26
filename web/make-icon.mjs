// Fabrique app/icon.ico depuis static/icon.svg. À relancer seulement si le logo change.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync(new URL('./static/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const pngs = [];
for (const size of [16, 32, 48, 256]) {
	const page = await browser.newPage({ viewport: { width: size, height: size } });
	await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px}</style>${svg}`);
	pngs.push([size, await page.screenshot({ omitBackground: true })]);
}
await browser.close();
const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(pngs.length, 4);
let offset = head.length;
pngs.forEach(([size, png], i) => {
	const o = 6 + i * 16;
	head.writeUInt8(size % 256, o);
	head.writeUInt8(size % 256, o + 1);
	head.writeUInt16LE(1, o + 4);
	head.writeUInt16LE(32, o + 6);
	head.writeUInt32LE(png.length, o + 8);
	head.writeUInt32LE(offset, o + 12);
	offset += png.length;
});
writeFileSync(
	new URL('../app/icon.ico', import.meta.url),
	Buffer.concat([head, ...pngs.map(([, p]) => p)])
);
