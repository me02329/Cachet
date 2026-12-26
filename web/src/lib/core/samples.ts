/** Messages entièrement fictifs : domaines .example et adresses IP de documentation. */
import { L } from '#lib/i18n.svelte.ts';

export interface Sample {
	id: string;
	title: () => string;
	hint: () => string;
	raw: string;
}
const s = (id: string, title: () => string, hint: () => string, raw: string): Sample => ({
	id,
	title,
	hint,
	raw: raw.trim() + '\n'
});

export const SAMPLES: Sample[] = [
	s(
		'direct',
		() => L('Normal message', 'Message normal'),
		() => L('Direct sending, everything aligned', 'Envoi direct, tout est aligné'),
		`
Return-Path: <claire.morel@north-studio.example>
Received: from mx-in-01.enterprise.example (mx-in-01.enterprise.example [10.20.0.11])
	by mailboxes.enterprise.example (Postfix) with ESMTPS id 4Xk2Lm3Pq9z7
	for <paul.garnier@enterprise.example>; Tue, 15 Dec 2026 09:12:09 +0100 (CET)
Authentication-Results: mx-in-01.enterprise.example;
	dkim=pass (2048-bit key) header.d=north-studio.example header.s=s2026 header.b=Qx81;
	spf=pass (mx-in-01.enterprise.example: domain of claire.morel@north-studio.example designates 192.0.2.25 as permitted sender) smtp.mailfrom=claire.morel@north-studio.example;
	dmarc=pass (p=reject dis=none) header.from=north-studio.example
Received: from smtp.north-studio.example (smtp.north-studio.example [192.0.2.25])
	(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits))
	by mx-in-01.enterprise.example (Postfix) with ESMTPS id 4Xk2Lk1Nw2z5
	for <paul.garnier@enterprise.example>; Tue, 15 Dec 2026 09:12:07 +0100 (CET)
Received: from claire-pc.north-studio.example (unknown [10.1.4.22])
	by smtp.north-studio.example (Postfix) with ESMTPSA id 7C1D2A004F
	for <paul.garnier@enterprise.example>; Tue, 15 Dec 2026 09:12:05 +0100 (CET)
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=north-studio.example;
	s=s2026; t=1797322325; h=from:to:subject:date:message-id:mime-version;
	bh=47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=; b=RmljdGlm
From: Claire Morel <claire.morel@north-studio.example>
To: Paul Garnier <paul.garnier@enterprise.example>
Subject: =?UTF-8?Q?Notes_from_Monday=E2=80=99s_meeting?=
Date: Tue, 15 Dec 2026 09:12:03 +0100
Message-ID: <8f1c2d90-77a1-4b0e@north-studio.example>
User-Agent: Mozilla Thunderbird
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8`
	),
	s(
		'spoof',
		() => L('Fake supplier', 'Faux fournisseur'),
		() => L('DMARC failed, replies diverted', 'DMARC en échec, réponses détournées'),
		`
Return-Path: <bounce@quick-invoices.example>
Received: from mx-in-02.enterprise.example (mx-in-02.enterprise.example [10.20.0.12])
	by mailboxes.enterprise.example (Postfix) with ESMTPS id 5Bq8Wt6Rz1z4
	for <accounts@enterprise.example>; Wed, 16 Dec 2026 07:48:31 +0100 (CET)
Authentication-Results: mx-in-02.enterprise.example;
	spf=pass smtp.mailfrom=bounce@quick-invoices.example;
	dkim=pass header.d=quick-invoices.example header.s=k1;
	dmarc=fail (p=reject dis=none) header.from=supplier-alpha.example
Received: from mailer.quick-invoices.example (unknown [203.0.113.45])
	by mx-in-02.enterprise.example (Postfix) with ESMTP id 5Bq8Ws2Kd8z3
	for <accounts@enterprise.example>; Wed, 16 Dec 2026 07:48:29 +0100 (CET)
Received: from localhost (localhost [127.0.0.1])
	by mailer.quick-invoices.example (Postfix) with SMTP id 9A2F1
	for <accounts@enterprise.example>; Wed, 16 Dec 2026 10:48:25 +0400
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/simple; d=quick-invoices.example;
	s=k1; h=from:to:subject:date; bh=ZmljdGlm; b=ZmljdGlm
X-PHP-Originating-Script: 33:send.php
From: "Accounts - billing@supplier-alpha.com" <billing@supplier-alpha.example>
Reply-To: payments.supplier.alpha@gmail.com
To: accounts@enterprise.example
Subject: Re: URGENT - change of bank details before tonight
Date: Mon, 16 Dec 2026 10:48:25 +0400
Message-ID: <20261216064825.9A2F1@mailer.quick-invoices.example>
X-Mailer: PHPMailer 6.9.1
X-Priority: 1 (Highest)
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="lot"

--lot
Content-Type: text/html; charset=UTF-8

<p>Hello, please confirm our new bank details before tonight:</p>
<p><a href="http://alpha-payments-portal.example/confirm?id=4412">www.supplier-alpha.example/customer-area</a></p>
<img src="http://track.quick-invoices.example/o.gif" width="1" height="1">
--lot
Content-Type: application/octet-stream; name="INVOICE_2026.pdf.js"
Content-Disposition: attachment; filename="INVOICE_2026.pdf.js"
Content-Transfer-Encoding: base64

RXhlbXBsZSBpbm9mZmVuc2lm
--lot--`
	),
	s(
		'lookalike',
		() => L('Lookalike domain', 'Domaine sosie'),
		() =>
			L(
				'Everything passes, but the domain imitates yours',
				'Tout réussit, mais le domaine imite le vôtre'
			),
		`
Return-Path: <ceo@enterprlse.example>
Received: from mx-in-01.enterprise.example (mx-in-01.enterprise.example [10.20.0.11])
	by mailboxes.enterprise.example (Postfix) with ESMTPS id 6Cq1Aa2Bz9
	for <paul.garnier@enterprise.example>; Thu, 17 Dec 2026 17:52:14 +0100 (CET)
Authentication-Results: mx-in-01.enterprise.example;
	spf=pass smtp.mailfrom=ceo@enterprlse.example;
	dkim=pass header.d=enterprlse.example header.s=mail;
	dmarc=pass (p=none dis=none) header.from=enterprlse.example
Received: from vps41.hosting.example (vps41.hosting.example [198.51.100.41])
	(using TLSv1.3 with cipher TLS_AES_128_GCM_SHA256 (128/128 bits))
	by mx-in-01.enterprise.example (Postfix) with ESMTPS id 6Cq1Az8Xz2
	for <paul.garnier@enterprise.example>; Thu, 17 Dec 2026 17:52:12 +0100 (CET)
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=enterprlse.example;
	s=mail; h=from:to:subject:date:message-id; bh=ZmljdGlm; b=ZmljdGlm
From: Chief Executive <ceo@enterprlse.example>
To: Paul Garnier <paul.garnier@enterprise.example>
Subject: Confidential transfer
Date: Thu, 17 Dec 2026 17:52:10 +0100
Message-ID: <c1a5@enterprlse.example>
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8`
	),
	s(
		'newsletter',
		() => L('Newsletter', "Lettre d'information"),
		() => L('Legitimate sending platform', "Plateforme d'envoi légitime"),
		`
Return-Path: <bounce-8812@send.mail-platform.example>
Received: from mx-in-01.enterprise.example (mx-in-01.enterprise.example [10.20.0.11])
	by mailboxes.enterprise.example (Postfix) with ESMTPS id 7Dr3Cc4Dz1
	for <paul.garnier@enterprise.example>; Fri, 18 Dec 2026 10:00:44 +0100 (CET)
Authentication-Results: mx-in-01.enterprise.example;
	spf=pass smtp.mailfrom=bounce-8812@send.mail-platform.example;
	dkim=pass header.d=harbour-books.example header.s=pm1;
	dkim=pass header.d=mail-platform.example header.s=pm;
	dmarc=pass (p=quarantine dis=none) header.from=harbour-books.example
Received: from out-17.mail-platform.example (out-17.mail-platform.example [192.0.2.117])
	(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits))
	by mx-in-01.enterprise.example (Postfix) with ESMTPS id 7Dr3Cb9Yz6
	for <paul.garnier@enterprise.example>; Fri, 18 Dec 2026 10:00:42 +0100 (CET)
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=harbour-books.example;
	s=pm1; h=from:to:subject:date:message-id:list-unsubscribe; bh=ZmljdGlm; b=ZmljdGlm
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=mail-platform.example;
	s=pm; h=from:to:subject:date:message-id; bh=ZmljdGlm; b=ZmljdGlm
From: Harbour Books <news@harbour-books.example>
To: paul.garnier@enterprise.example
Reply-To: contact@harbour-books.example
Subject: =?UTF-8?B?RGVjZW1iZXLigJlzIG5ldyBib29rcw==?=
Date: Fri, 18 Dec 2026 10:00:40 +0100
Message-ID: <8812.55120@send.mail-platform.example>
List-Unsubscribe: <https://mail-platform.example/u/8812>
List-Unsubscribe-Post: List-Unsubscribe=One-Click
Feedback-ID: 8812:books:pm
MIME-Version: 1.0
Content-Type: multipart/alternative; boundary="b1"`
	),
	s(
		'liste',
		() => L('Mailing list', 'Liste de diffusion'),
		() =>
			L('SPF and DKIM broken by a legitimate relay', 'SPF et DKIM cassés par un relais légitime'),
		`
Return-Path: <project-bounces@lists.open-group.example>
Received: from mx-in-02.enterprise.example (mx-in-02.enterprise.example [10.20.0.12])
	by mailboxes.enterprise.example (Postfix) with ESMTPS id 8Es5Ee6Fz3
	for <paul.garnier@enterprise.example>; Sat, 19 Dec 2026 15:31:20 +0100 (CET)
Authentication-Results: mx-in-02.enterprise.example;
	spf=pass smtp.mailfrom=project-bounces@lists.open-group.example;
	dkim=fail (body hash did not verify) header.d=university.example header.s=u1;
	dmarc=fail (p=none dis=none) header.from=university.example
Received: from lists.open-group.example (lists.open-group.example [198.51.100.80])
	(using TLSv1.2 with cipher ECDHE-RSA-AES256-GCM-SHA384 (256/256 bits))
	by mx-in-02.enterprise.example (Postfix) with ESMTPS id 8Es5Ed1Gz8
	for <paul.garnier@enterprise.example>; Sat, 19 Dec 2026 15:31:18 +0100 (CET)
Received: from smtp.university.example (smtp.university.example [192.0.2.60])
	by lists.open-group.example (Postfix) with ESMTPS id 3F7A1
	for <project@lists.open-group.example>; Sat, 19 Dec 2026 13:02:41 +0100 (CET)
ARC-Seal: i=1; a=rsa-sha256; d=open-group.example; s=arc; cv=none; b=ZmljdGlm
ARC-Authentication-Results: i=1; lists.open-group.example;
	dkim=pass header.d=university.example; spf=pass smtp.mailfrom=university.example;
	dmarc=pass header.from=university.example
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/simple; d=university.example;
	s=u1; h=from:to:subject:date:message-id; bh=ZmljdGlm; b=ZmljdGlm
From: Lina Perrot <lina.perrot@university.example>
To: project@lists.open-group.example
Subject: [project] Review of chapter 3
Date: Sat, 19 Dec 2026 13:02:38 +0100
Message-ID: <a77c@university.example>
List-Id: Project <project.lists.open-group.example>
List-Post: <mailto:project@lists.open-group.example>
Precedence: list
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8`
	),
	s(
		'forge',
		() => L('Forged results', 'Résultats forgés'),
		() => L('A fake “pass” slipped in by the sender', 'Un faux « pass » glissé par l’émetteur'),
		`
Return-Path: <support@paypa1-security.example>
Received: from mx-in-01.enterprise.example (mx-in-01.enterprise.example [10.20.0.11])
	by mailboxes.enterprise.example (Postfix) with ESMTPS id 9Ft7Gg8Hz2
	for <paul.garnier@enterprise.example>; Sun, 20 Dec 2026 03:14:09 +0100 (CET)
Authentication-Results: mx-in-01.enterprise.example;
	spf=softfail smtp.mailfrom=support@paypa1-security.example; dkim=none; dmarc=none header.from=paypa1-security.example
Received: from [203.0.113.99] (unknown [203.0.113.99])
	by mx-in-01.enterprise.example (Postfix) with SMTP id 9Ft7Gf3Jz7
	for <paul.garnier@enterprise.example>; Sun, 20 Dec 2026 03:14:07 +0100 (CET)
Authentication-Results: mx-in-01.enterprise.example; spf=pass smtp.mailfrom=paypal.com;
	dkim=pass header.d=paypal.com; dmarc=pass header.from=paypal.com
Received: from mx1.paypal.com (mx1.paypal.com [192.0.2.7])
	by mx-in-01.enterprise.example (Postfix) with ESMTPS id 1Aa2Bb3Cz4;
	Sun, 20 Dec 2026 09:14:00 +0100 (CET)
From: "PayPal Service" <support@paypa1-security.example>
To: paul.garnier@enterprise.example
Subject: =?UTF-8?B?WW91ciBhY2PQvnVudCBoYXMgYmVlbiBsaW1pdGVk?=
Date: Sun, 20 Dec 2026 03:14:01 +0100
MIME-Version: 1.0
Content-Type: text/html; charset=UTF-8`
	),
	s(
		'm365',
		() => 'Microsoft 365',
		() => L('Exchange fields, filtering bypassed', 'Champs Exchange, filtrage contourné'),
		`
Received: from PR3P189MB0001.EURP189.PROD.OUTLOOK.COM (2001:db8:102:8c::11)
	by DB9P189MB0002.EURP189.PROD.OUTLOOK.COM with HTTPS; Mon, 21 Dec 2026
	08:05:19 +0000
Received: from AM6PR01CA0050.eurprd01.prod.exchangelabs.com (2001:db8:20b:e0::27)
	by PR3P189MB0001.EURP189.PROD.OUTLOOK.COM (2001:db8:102:8c::11) with Microsoft
	SMTP Server (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id
	15.20.8272.12; Mon, 21 Dec 2026 08:05:16 +0000
Authentication-Results: spf=pass (sender IP is 192.0.2.200)
 smtp.mailfrom=south-partner.example; dkim=none (message not signed)
 header.d=none;dmarc=bestguesspass action=none
 header.from=south-partner.example;compauth=pass reason=109
Received-SPF: Pass (protection.outlook.com: domain of south-partner.example
 designates 192.0.2.200 as permitted sender)
 receiver=protection.outlook.com; client-ip=192.0.2.200;
 helo=mail.south-partner.example; pr=C
Received: from mail.south-partner.example (192.0.2.200) by
 AM6PR01MB0099.mail.protection.outlook.com (10.167.16.10) with Microsoft SMTP
 Server (version=TLS1_3, cipher=TLS_AES_256_GCM_SHA384) id 15.20.8272.9 via
 Frontend Transport; Mon, 21 Dec 2026 08:05:15 +0000
Return-Path: hugo@south-partner.example
From: Hugo Lenoir <hugo@south-partner.example>
To: Paul Garnier <paul.garnier@enterprise.example>
Subject: January schedule
Date: Mon, 21 Dec 2026 04:40:11 +0000
Message-ID: <001a01dc7250$77e0@south-partner.example>
X-MS-Exchange-Organization-SCL: -1
X-MS-Exchange-Organization-AuthAs: Anonymous
X-Forefront-Antispam-Report: CIP:192.0.2.200;CTRY:FR;LANG:fr;SCL:-1;SRV:;IPV:NLI;SFV:SKN;H:mail.south-partner.example;PTR:mail.south-partner.example;CAT:NONE;DIR:INB;
X-Microsoft-Antispam: BCL:0;
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="b2"`
	)
];
