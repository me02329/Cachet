import { defineConfig, devices } from '@playwright/test';

/** Les tests tournent contre l'exécutable livré : `scripts/build.ps1` d'abord. */
const PORT = 47990;
/** CACHET_EXE=../app/target/debug/cachet.exe : lit web/build sur le disque, sans recompiler. */
const EXE = process.env.CACHET_EXE ?? '../dist/Cachet.exe';
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	fullyParallel: true,
	workers: 4,
	forbidOnly: !!process.env.CI,
	reporter: 'list',
	use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /analyse\.e2e\.ts/ }
	],
	webServer: {
		command: `"${EXE}" --no-open --port ${PORT}`,
		port: PORT,
		reuseExistingServer: false
	}
});
