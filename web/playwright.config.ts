import { defineConfig, devices } from '@playwright/test';

/** Les tests ouvrent le fichier livré, sans serveur : `scripts/build.ps1` d'abord. */
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	fullyParallel: true,
	workers: 4,
	forbidOnly: !!process.env.CI,
	reporter: 'list',
	use: { trace: 'retain-on-failure' },
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } },
		// Moteur de Safari.
		{ name: 'webkit', use: { ...devices['Desktop Safari'] } }
	]
});
