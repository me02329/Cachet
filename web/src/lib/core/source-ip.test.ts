import { describe, expect, it } from 'vitest';
import { ipNames, ipOwner, reverseLookup, type Resolver } from './dns';

const dns =
	(records: Record<string, string[]>): Resolver =>
	(name, type) =>
		Promise.resolve(records[`${type} ${name}`] ?? []);

describe('IP source', () => {
	it('écrit les noms inverses, IPv4 et IPv6', () => {
		expect(ipNames('192.0.2.25')).toEqual({
			reverse: '25.2.0.192.in-addr.arpa',
			owner: '25.2.0.192.origin.asn.cymru.com'
		});
		expect(ipNames('2001:db8::1').reverse).toBe(`1.${'0.'.repeat(23)}8.b.d.0.1.0.0.2.ip6.arpa`);
	});
	it('rapproche le nom confirmé du domaine de l’expéditeur', async () => {
		const r = await reverseLookup(
			'192.0.2.25',
			'north-studio.example',
			dns({
				'PTR 25.2.0.192.in-addr.arpa': ['smtp.north-studio.example.'],
				'A smtp.north-studio.example': ['192.0.2.25']
			})
		);
		expect(r).toEqual({
			names: [{ host: 'smtp.north-studio.example', confirmed: true }],
			matches: true
		});
	});
	it('ne croit pas un nom inverse que le domaine ne confirme pas', async () => {
		const r = await reverseLookup(
			'203.0.113.45',
			'bank.example',
			dns({
				'PTR 45.113.0.203.in-addr.arpa': ['mail.bank.example'],
				'A mail.bank.example': ['192.0.2.1']
			})
		);
		expect(r.names[0]!.confirmed).toBe(false);
		expect(r.matches).toBe(false);
	});
	it('nomme l’opérateur, ou rien si l’adresse est inconnue', async () => {
		const r = dns({
			'TXT 8.8.8.8.origin.asn.cymru.com': ['15169 | 8.8.8.0/24 | US | arin | 2023-12-28'],
			'TXT AS15169.asn.cymru.com': ['15169 | US | arin | 2000-03-30 | GOOGLE - Google LLC, US']
		});
		expect(await ipOwner('8.8.8.8', r)).toEqual({
			asn: '15169',
			name: 'GOOGLE - Google LLC, US',
			country: 'US',
			network: '8.8.8.0/24'
		});
		expect(await ipOwner('192.0.2.1', r)).toBeNull();
	});
});
