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
		{ name: 'firefox', testIgnore: '**/windows.e2e.ts', use: { ...devices['Desktop Firefox'] } },
		// Moteur de Safari.
		{ name: 'webkit', testIgnore: '**/windows.e2e.ts', use: { ...devices['Desktop Safari'] } }
	]
});
