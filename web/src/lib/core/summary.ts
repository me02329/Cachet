/** Récit de l'analyse en quelques phrases, pour un lecteur qui ne connaît pas ces champs. */
import { L } from '#lib/i18n.svelte.ts';
import type { Analysis } from './analyze';
import { formatDuration } from './date';
import { FREEMAIL } from './brands';
import { orgDomain } from './domain';

export function summarize(a: Analysis): string[] {
	const out: string[] = [];
	const from = a.from[0];
	if (from)
		out.push(
			L(
				`The message shows ${from.name ? `“${from.name}”, ` : ''}${from.address} as its sender.`,
				`Le message affiche ${from.name ? `« ${from.name} », ` : ''}${from.address} comme expéditeur.`
			)
		);
	else out.push(L('The message shows no sender.', "Le message n'affiche aucun expéditeur."));
	const edge = a.route.edge;
	if (edge) {
		const who = edge.rdns ?? edge.ip ?? edge.helo;
		const note =
			edge.rdns && edge.ip
				? ` (${edge.ip})`
				: edge.rdnsUnknown
					? L(', an address with no name', ', une adresse sans nom')
					: '';
		out.push(
			L(
				`It was handed to ${a.route.receiver || 'your mail system'} by ${who}${note}.`,
				`Il a été remis à ${a.route.receiver || 'votre messagerie'} par ${who}${note}.`
			)
		);
	} else if (a.route.hops.length)
		out.push(
			L(
				'No entry from outside was recognised: internal message, or incomplete headers.',
				"Aucun passage depuis l'extérieur n'a été reconnu : message interne, ou en-têtes incomplets."
			)
		);
	const { auth } = a;
	const proof = [
		auth.spf?.result === 'pass' && auth.spf.align !== 'none' ? 'SPF' : '',
		auth.dkim.some((d) => d.result === 'pass' && d.align !== 'none') ? 'DKIM' : ''
	].filter(Boolean);
	const reserve =
		auth.trust === 'unconfirmed'
			? L(
					', provided these results really come from your server',
					', sous réserve que ces résultats viennent bien de votre serveur'
				)
			: '';
	if (auth.computed === 'pass')
		out.push(
			L(
				`${proof.join(' and ')} confirm${proof.length > 1 ? '' : 's'} that ${orgDomain(a.fromDomain)} sent it${reserve}. This identifies the domain, not the honesty of its owner.`,
				`${proof.join(' et ')} confirme${proof.length > 1 ? 'nt' : ''} que ${orgDomain(a.fromDomain)} est à l'origine de l'envoi${reserve}. Cela identifie le domaine, pas l'honnêteté de son propriétaire.`
			)
		);
	else if (auth.computed === 'fail')
		out.push(
			L(
				`Nothing proves that ${a.fromDomain || 'this domain'} sent it${reserve}.`,
				`Rien ne prouve que ${a.fromDomain || 'ce domaine'} soit à l'origine de l'envoi${reserve}.`
			)
		);
	else
		out.push(
			L(
				'The headers do not say whether the sender was verified.',
				"Les en-têtes ne disent pas si l'expéditeur a été vérifié."
			)
		);
	const reply = a.replyTo[0];
	if (reply && orgDomain(reply.domain) !== orgDomain(a.fromDomain))
		out.push(
			L(
				`A reply would go to ${reply.address}${FREEMAIL.has(orgDomain(reply.domain)) ? ', a free webmail address' : ''}.`,
				`Une réponse partirait vers ${reply.address}${FREEMAIL.has(orgDomain(reply.domain)) ? ', une messagerie grand public' : ''}.`
			)
		);
	if (a.content?.protection.some((p) => p.what === 'encrypted'))
		out.push(
			L(
				'The content is encrypted: its links and attachments were not examined.',
				"Le contenu est chiffré : ses liens et ses pièces jointes n'ont pas été examinés."
			)
		);
	if (a.route.total !== null && a.route.total > 3_600_000)
		out.push(
			L(
				`Delivery took ${formatDuration(a.route.total)}.`,
				`Son acheminement a duré ${formatDuration(a.route.total)}.`
			)
		);
	return out;
}
