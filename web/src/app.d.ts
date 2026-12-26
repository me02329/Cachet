declare global {
	interface Window {
		/** Défini par src/app.html. */
		applyTheme(choice: string): void;
	}
	namespace App {}
}
export {};
