// Chargé avant le rendu pour éviter un éclair de thème ; fichier externe à cause de la CSP.
window.applyTheme = function (choice) {
	var known = ['clair', 'sombre', 'sepia', 'contraste'].indexOf(choice) >= 0;
	var system = window.matchMedia('(prefers-contrast: more)').matches
		? 'contraste'
		: window.matchMedia('(prefers-color-scheme: dark)').matches
			? 'sombre'
			: 'clair';
	document.documentElement.dataset.theme = known ? choice : system;
};
(function () {
	var choice = null;
	try {
		choice = localStorage.getItem('cachet.theme');
	} catch {
		/* stockage refusé : thème du système */
	}
	window.applyTheme(choice);
})();
