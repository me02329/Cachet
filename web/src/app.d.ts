declare global {
	interface Window {
		/** Défini par static/theme.js. */
		applyTheme(choice: string): void;
	}
	namespace App {}
}
export {};
