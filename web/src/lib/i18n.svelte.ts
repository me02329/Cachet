/** Langue de l'interface. Anglais par défaut, français au choix ; chaque texte porte ses deux versions. */
export type Locale = 'en' | 'fr';
const KEY = 'cachet.language';

class I18n {
	locale = $state<Locale>('en');

	set(locale: Locale) {
		this.locale = locale;
		document.documentElement.lang = locale;
		try {
			localStorage.setItem(KEY, locale);
		} catch {
			/* stockage refusé : la langue vaut pour cette page */
		}
	}
	restore() {
		try {
			if (localStorage.getItem(KEY) === 'fr') this.set('fr');
		} catch {
			/* stockage refusé : anglais */
		}
	}
}
export const i18n = new I18n();

/** À appeler au moment de l'affichage : évalué une fois au chargement, le texte resterait figé. */
export const L = <T>(en: T, fr: T): T => (i18n.locale === 'fr' ? fr : en);
/** Texte gardé en mémoire, relu dans la langue du moment. */
export type Text = string | (() => string);
export const read = (t: Text) => (typeof t === 'string' ? t : t());
