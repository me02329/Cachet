/**
 * Suit la taille d'un élément. L'effet attend l'image suivante : changer la mise en page pendant la
 * mesure fait signaler une boucle par Safari.
 */
export const measure = (done: (width: number) => void) => (node: Element) => {
	let frame = 0;
	done(node.clientWidth);
	const watch = new ResizeObserver(() => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => done(node.clientWidth));
	});
	watch.observe(node);
	return () => {
		cancelAnimationFrame(frame);
		watch.disconnect();
	};
};
