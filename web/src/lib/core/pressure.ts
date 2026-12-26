/** Ressorts habituels d'une fraude dans le texte du message, en français et en anglais. */

export type Pressure = 'money' | 'account' | 'urgency' | 'secrecy';
export interface Signal {
	kind: Pressure;
	/** Passage du message, pour preuve. */
	quote: string;
}

// Apostrophes, accents et espaces sont ramenés à une forme simple avant la recherche.
const WORDS: Record<Pressure, RegExp> = {
	money:
		/\b(virements? (?:de|vers|urgent|bancaire)|iban|(?:nouve\w+|changement de) (?:rib|coordonnees bancaires|compte bancaire)|reglez les frais|frais de (?:reexpedition|livraison|douane)|cartes? cadeaux?|wire transfer|(?:new|updated|change of) bank (?:details|account)|gift cards?|(?:redelivery|customs) fee)\b/,
	account:
		/\b((?:validez|verifiez|confirmez|reactivez) votre (?:compte|identite|mot de passe)|votre (?:compte|boite aux lettres) (?:sera|a ete|a atteint)|(?:verify|confirm|validate|reactivate) your (?:account|identity|password)|your (?:account|mailbox) (?:will be|has been|has reached))\b/,
	urgency:
		/\b(dans les \d+ ?(?:heures?|h)|(?:avant|sous) \d+ ?(?:heures?|h)|de toute urgence|en urgence|tres urgent|immediatement|faute de quoi|within \d+ hours?|as soon as possible|immediately|before tonight)\b/,
	secrecy:
		/\b(strictement confidentiel(?:le)?|n'en parlez a personne|ne (?:peux|pourrai) pas etre joint|repondez-moi uniquement|strictly confidential|do not (?:tell|discuss this with) anyone|cannot be reached|reply only to this)\b/
};

export function readPressure(text: string): Signal[] {
	const clean = text.slice(0, 100_000).replace(/\s+/g, ' ');
	const simple = [...clean]
		.map((c) => {
			const base = c === '’' ? "'" : c.normalize('NFD')[0]!.toLowerCase();
			// Même longueur que l'original : la position sert à citer le passage.
			return base.length === c.length ? base : c;
		})
		.join('');
	return (Object.keys(WORDS) as Pressure[]).flatMap((kind) => {
		const m = WORDS[kind].exec(simple);
		if (!m) return [];
		const start = Math.max(0, m.index - 30);
		const end = m.index + m[0].length + 30;
		return [
			{
				kind,
				quote: `${start ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`
			}
		];
	});
}
