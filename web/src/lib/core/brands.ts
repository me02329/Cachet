/** Marques souvent imitées et leurs domaines d'envoi habituels. Liste indicative, à compléter au besoin. */
export interface Brand {
	name: string;
	/** Noms recherchés dans le nom affiché, en minuscules. */
	aliases: string[];
	domains: string[];
}
const b = (name: string, domains: string, aliases = name.toLowerCase()): Brand => ({
	name,
	aliases: aliases.split('|'),
	domains: domains.split(' ')
});
export const BRANDS: Brand[] = [
	b(
		'Microsoft',
		'microsoft.com microsoftonline.com office.com office365.com outlook.com live.com hotmail.com sharepoint.com azure.com microsoftsupport.com',
		'microsoft|office 365|microsoft 365|onedrive|sharepoint'
	),
	b('Google', 'google.com gmail.com youtube.com googlemail.com', 'google|gmail'),
	b('Apple', 'apple.com icloud.com me.com', 'apple|icloud'),
	b('Amazon', 'amazon.com amazon.fr amazon.co.uk amazon.de amazonses.com amazonaws.com', 'amazon'),
	b('PayPal', 'paypal.com paypal.fr paypal.co.uk'),
	b('Netflix', 'netflix.com'),
	b('Facebook', 'facebook.com facebookmail.com meta.com', 'facebook'),
	b('Instagram', 'instagram.com'),
	b('LinkedIn', 'linkedin.com'),
	b('WhatsApp', 'whatsapp.com'),
	b('DocuSign', 'docusign.com docusign.net'),
	b('Dropbox', 'dropbox.com dropboxmail.com'),
	b('Adobe', 'adobe.com adobesign.com echosign.com'),
	b('DHL', 'dhl.com dhl.fr dhl.de'),
	b('UPS', 'ups.com'),
	b('FedEx', 'fedex.com'),
	b('Chronopost', 'chronopost.fr'),
	b('Colissimo', 'colissimo.fr laposte.fr'),
	b('La Poste', 'laposte.fr laposte.net labanquepostale.fr', 'la poste|laposte'),
	b('Mondial Relay', 'mondialrelay.fr mondialrelay.com', 'mondial relay'),
	b('Impôts', 'impots.gouv.fr dgfip.finances.gouv.fr', 'impots.gouv|impots gouv|dgfip'),
	b('Ameli', 'ameli.fr assurance-maladie.fr', 'ameli|assurance maladie'),
	b('ANTAI', 'antai.gouv.fr', 'antai'),
	b('BNP Paribas', 'bnpparibas.com bnpparibas.net bnpparibas', 'bnp paribas'),
	b('Crédit Agricole', 'credit-agricole.fr ca-paris.fr', 'credit agricole'),
	b('Société Générale', 'socgen.com societegenerale.fr', 'societe generale'),
	b('LCL', 'lcl.fr', 'lcl'),
	b("Caisse d'Épargne", 'caisse-epargne.fr', "caisse d'epargne|caisse epargne"),
	b('Boursorama', 'boursorama.fr boursorama.com boursobank.com', 'boursorama|boursobank'),
	b('Revolut', 'revolut.com'),
	b('OVHcloud', 'ovh.com ovhcloud.com ovh.net', 'ovhcloud|ovh'),
	b('GitHub', 'github.com githubusercontent.com'),
	b('Zoom', 'zoom.us zoom.com', 'zoom'),
	b('Doctolib', 'doctolib.fr doctolib.de doctolib.it doctolib.com'),
	b('Vinted', 'vinted.com vinted.fr vinted.de vinted.es vinted.it'),
	b('Leboncoin', 'leboncoin.fr'),
	b('MetaMask', 'metamask.io consensys.net consensys.io', 'metamask'),
	b('Trust Wallet', 'trustwallet.com', 'trust wallet|trustwallet'),
	b('Ledger', 'ledger.com ledger.fr'),
	b('Binance', 'binance.com binance.fr'),
	b('Coinbase', 'coinbase.com'),
	b(
		'Santander',
		'santander.com santander.com.br santander.es santander.co.uk santander.pt santander.de'
	),
	b('Bradesco', 'bradesco.com.br'),
	b('Itaú', 'itau.com.br itau.com itau-unibanco.com.br', 'itau'),
	b('Correios', 'correios.com.br')
];

export const FREEMAIL = new Set(
	'gmail.com googlemail.com outlook.com outlook.fr hotmail.com hotmail.fr live.com live.fr msn.com yahoo.com yahoo.fr ymail.com icloud.com me.com aol.com gmx.com gmx.fr gmx.net mail.com mail.ru yandex.com yandex.ru proton.me protonmail.com pm.me tutanota.com tuta.com laposte.net orange.fr wanadoo.fr free.fr sfr.fr bbox.fr zoho.com qq.com 163.com'.split(
		' '
	)
);
