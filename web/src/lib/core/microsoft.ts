/**
 * Codes de Microsoft 365 / Defender.
 * Source : learn.microsoft.com/defender-office-365/message-headers-eop-mdo (page du 05/12/2026).
 */
import { L } from '#lib/i18n.svelte.ts';
import type { Header } from './headers';

export type Tone = 'good' | 'neutral' | 'warn' | 'bad';
export interface MsField {
	key: string;
	label: string;
	value: string;
	meaning: string;
	tone: Tone;
}

const CAT = (): Record<string, [string, Tone]> => ({
	AMP: [L('Malware', 'Logiciel malveillant'), 'bad'],
	BIMP: [L('Brand impersonation', 'Usurpation de marque'), 'bad'],
	BULK: [L('Bulk mail', 'Envoi en masse'), 'warn'],
	DIMP: [L('Domain impersonation', 'Usurpation de domaine'), 'bad'],
	FTBP: [
		L('Attachment type blocked by anti-malware', "Type de pièce jointe bloqué par l'antimalware"),
		'bad'
	],
	GIMP: [
		L(
			'Impersonation detected by mailbox intelligence',
			"Usurpation détectée par l'intelligence de boîte"
		),
		'bad'
	],
	HPHSH: [L('Phishing, high confidence', 'Hameçonnage, confiance élevée'), 'bad'],
	HPHISH: [L('Phishing, high confidence', 'Hameçonnage, confiance élevée'), 'bad'],
	HSPM: [L('Spam, high confidence', 'Spam, confiance élevée'), 'bad'],
	INTOS: [
		L('Phishing from inside the organisation', "Hameçonnage interne à l'organisation"),
		'bad'
	],
	MALW: [L('Malware', 'Logiciel malveillant'), 'bad'],
	NONE: [L('No threat retained', 'Aucune menace retenue'), 'neutral'],
	OSPM: [L('Outbound spam', 'Spam sortant'), 'warn'],
	PHSH: [L('Phishing', 'Hameçonnage'), 'bad'],
	SAP: [
		L('Malicious attachment (Safe Attachments)', 'Pièce jointe malveillante (Safe Attachments)'),
		'bad'
	],
	SPM: ['Spam', 'warn'],
	SPOOF: [L('Sender spoofing', "Usurpation d'expéditeur"), 'bad'],
	UIMP: [L('User impersonation', "Usurpation d'utilisateur"), 'bad']
});
const SFV = (): Record<string, [string, Tone]> => ({
	BLK: [
		L(
			"Blocked: sender on the user's block list",
			"Bloqué : expéditeur dans la liste noire de l'utilisateur"
		),
		'bad'
	],
	NSPM: [L('Judged not spam', 'Jugé non indésirable'), 'neutral'],
	SFE: [
		L(
			'Filtering skipped: sender approved by the user',
			"Filtrage sauté : expéditeur approuvé par l'utilisateur"
		),
		'warn'
	],
	SKA: [
		L(
			'Filtering skipped: sender allowed by an anti-spam policy',
			'Filtrage sauté : expéditeur autorisé par une stratégie antispam'
		),
		'warn'
	],
	SKB: [
		L(
			'Marked as spam: sender blocked by a policy',
			'Marqué spam : expéditeur bloqué par une stratégie'
		),
		'bad'
	],
	SKI: [
		L(
			'Filtering skipped: IP on the allow list',
			"Filtrage sauté : IP dans la liste d'autorisation"
		),
		'warn'
	],
	SKN: [
		L(
			'Filtering skipped by a mail flow rule',
			'Filtrage sauté par une règle de flux de messagerie'
		),
		'warn'
	],
	SKQ: [L('Released from quarantine', 'Libéré de la quarantaine'), 'warn'],
	SKS: [
		L(
			'Marked as spam before filtering, by a mail flow rule',
			'Marqué spam avant le filtrage, par une règle de flux'
		),
		'bad'
	],
	SPM: [L('Marked as spam', 'Marqué comme spam'), 'bad']
});
const SFTY = (): Record<string, string> => ({
	'9.19': L('Domain impersonation', 'Usurpation de domaine'),
	'9.20': L('User impersonation', "Usurpation d'utilisateur"),
	'9.25': L('First contact with this sender', 'Premier contact avec cet expéditeur')
});
const REASON = (): Record<string, string> => ({
	'000': L(
		'DMARC failed with a quarantine or reject policy',
		'DMARC en échec avec une politique quarantine ou reject'
	),
	'001': L(
		'No authentication record published, or a weak policy',
		"Aucun enregistrement d'authentification publié, ou politique faible"
	),
	'002': L(
		'The organisation explicitly forbids this sender/domain pair',
		"L'organisation interdit explicitement cette paire expéditeur/domaine"
	),
	'010': L(
		'DMARC failed for a domain of your own organisation',
		'DMARC en échec sur un domaine de votre propre organisation'
	),
	'100': L('SPF or DKIM passed, domains aligned', 'SPF ou DKIM réussi, domaines alignés'),
	'101': L('DKIM-signed by the From domain', 'Signé en DKIM par le domaine du From'),
	'102': L('SPF passed, envelope and From aligned', 'SPF réussi, enveloppe et From alignés'),
	'103': L(
		'From aligns with the reverse DNS of the IP',
		"Le From s'aligne sur le DNS inverse de l'IP"
	),
	'104': L(
		'The reverse DNS of the IP aligns with From',
		"Le DNS inverse de l'IP s'aligne sur le From"
	),
	'108': L(
		'DKIM broken by a legitimate change in transit',
		'DKIM cassé par une modification légitime en transit'
	),
	'109': L(
		'No DMARC record, but the message would have passed',
		"Pas d'enregistrement DMARC, mais le message l'aurait respecté"
	),
	'111': L('DMARC error, but SPF or DKIM aligned', 'Erreur DMARC, mais SPF ou DKIM aligné'),
	'112': L(
		'DNS timeout while looking up the DMARC record',
		"Délai DNS dépassé en cherchant l'enregistrement DMARC"
	),
	'115': L(
		'Sent from a Microsoft 365 organisation that owns the domain',
		'Envoyé depuis une organisation Microsoft 365 propriétaire du domaine'
	),
	'116': L(
		'The MX of From aligns with the reverse DNS of the IP',
		"Le MX du From s'aligne sur le DNS inverse de l'IP"
	),
	'130': L(
		'A trusted ARC sealer overrode the DMARC failure',
		'Un scelleur ARC de confiance a pris le pas sur l’échec DMARC'
	),
	'201': L(
		'The reverse DNS of From aligns with the subnet of the IP',
		"Le DNS inverse du From s'aligne sur le sous-réseau de l'IP"
	),
	'202': L(
		'From aligns with the reverse DNS domain of the IP',
		"Le From s'aligne sur le domaine du DNS inverse de l'IP"
	),
	'501': L(
		'DMARC not enforced: valid non-delivery report',
		'DMARC non appliqué : avis de non-remise valide'
	),
	'502': L(
		'DMARC not enforced: non-delivery report for a message sent by the organisation',
		"DMARC non appliqué : avis de non-remise d'un message parti de l'organisation"
	),
	'601': L(
		"The sending domain is one of your organisation's domains",
		'Le domaine expéditeur est un domaine de votre organisation'
	),
	'905': L('DMARC not enforced: complex routing', 'DMARC non appliqué : routage complexe')
});
const FAMILY = (): Record<string, string> => ({
	'1': L(
		'Authentication passed, explicitly or implicitly',
		'Authentification réussie, explicite ou implicite'
	),
	'2': L('Partial implicit pass', 'Réussite implicite partielle'),
	'3': L('Composite authentication not checked', 'Authentification composite non vérifiée'),
	'4': L('Composite authentication bypassed', 'Authentification composite contournée'),
	'6': L('Implicit failure', 'Échec implicite'),
	'7': L(
		"Accepted on this infrastructure's history of legitimate sending",
		"Accepté sur l'historique d'envois légitimes de cette infrastructure"
	),
	'9': L('Composite authentication bypassed', 'Authentification composite contournée')
});
export const compauthReason = (code: string) =>
	REASON()[code] ?? FAMILY()[code[0] ?? ''] ?? L('Undocumented code', 'Code non documenté');

const DIR = (): Record<string, string> => ({
	INB: L('Inbound', 'Entrant'),
	OUT: L('Outbound', 'Sortant'),
	INT: L('Internal', 'Interne')
});

export function parseForefront(header: Header): MsField[] {
	const fields: MsField[] = [];
	for (const part of header.value.slice(0, 10_000).split(';')) {
		const cut = part.indexOf(':');
		if (cut < 0) continue;
		const key = part.slice(0, cut).trim().toUpperCase();
		const value = part.slice(cut + 1).trim();
		if (!value) continue;
		const add = (label: string, meaning: string, tone: Tone = 'neutral') =>
			fields.push({ key, label, value, meaning, tone });
		const table = (t: Record<string, [string, Tone]>) =>
			t[value.toUpperCase()] ?? [
				L('Undocumented value', 'Valeur non documentée'),
				'neutral' as Tone
			];
		if (key === 'CIP')
			add(
				L('Connecting IP', 'IP de connexion'),
				L(
					'Address that handed the message to Microsoft 365',
					'Adresse qui a remis le message à Microsoft 365'
				)
			);
		else if (key === 'CTRY')
			add(
				L('Country', 'Pays'),
				L(
					'Country of the connecting IP, sometimes different from the real origin',
					"Pays de l'IP de connexion, parfois différent de l'origine réelle"
				)
			);
		else if (key === 'LANG')
			add(
				L('Language', 'Langue'),
				L('Detected language of the message', 'Langue détectée du message')
			);
		else if (key === 'H')
			add(
				'HELO',
				L('Name announced by the connecting server', 'Nom annoncé par le serveur qui se connecte')
			);
		else if (key === 'PTR')
			add(
				L('Reverse DNS', 'DNS inverse'),
				L('Name associated with the IP in DNS', "Nom associé à l'IP dans le DNS")
			);
		else if (key === 'DIR')
			add(
				L('Direction', 'Sens'),
				DIR()[value.toUpperCase()] ?? L('Undocumented value', 'Valeur non documentée')
			);
		else if (key === 'CAT') add(L('Category', 'Catégorie'), ...table(CAT()));
		else if (key === 'SFV') add(L('Filter verdict', 'Verdict du filtre'), ...table(SFV()));
		else if (key === 'SRV')
			add(
				'Service',
				value.toUpperCase() === 'BULK'
					? L('Identified as bulk mail', 'Identifié comme envoi en masse')
					: L('Undocumented value', 'Valeur non documentée')
			);
		else if (key === 'IPV')
			add(
				L('IP reputation', 'Réputation IP'),
				value === 'CAL'
					? L(
							'Filtering skipped: IP on the allow list',
							"Filtrage sauté : IP dans la liste d'autorisation"
						)
					: value === 'NLI'
						? L('IP absent from reputation lists', 'IP absente des listes de réputation')
						: L('Undocumented value', 'Valeur non documentée'),
				value === 'CAL' ? 'warn' : 'neutral'
			);
		else if (key === 'SCL')
			add(
				L('Spam level', 'Niveau de spam'),
				sclMeaning(value),
				Number(value) >= 5 ? 'bad' : value === '-1' ? 'warn' : 'neutral'
			);
		else if (key === 'SFTY')
			add(
				L('Warning displayed', 'Alerte affichée'),
				SFTY()[value] ?? L('Anti-phishing safety tip', 'Conseil de sécurité anti-hameçonnage'),
				'warn'
			);
	}
	return fields;
}

export function sclMeaning(value: string): string {
	const n = Number(value);
	if (n === -1) return L('Spam filtering bypassed', 'Filtrage antispam contourné');
	if (n >= 0 && n <= 1) return L('Judged not spam', 'Jugé non indésirable');
	if (n >= 5 && n <= 6) return 'Spam';
	if (n >= 7) return L('Spam, high confidence', 'Spam, confiance élevée');
	return L('Intermediate value', 'Valeur intermédiaire');
}
