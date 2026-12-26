<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-sombre.svg">
    <img src="docs/logo-clair.svg" alt="Cachet" height="72">
  </picture>
</p>

<p align="center">Lecteur d'en-têtes de courriel, portable et local.</p>

Cachet lit les en-têtes d'un courriel et explique d'où il vient, par où il est passé et ce qui cloche. Chaque constat est relié à l'en-tête qui le prouve. L'outil tient dans un seul exécutable Windows, sans installation, et s'utilise dans le navigateur. Le message ne quitte pas l'ordinateur.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/constats-sombre.png">
  <img src="docs/constats-clair.png" alt="Vue Constats : un faux fournisseur, l'échec DMARC relié par un fil à l'en-tête Authentication-Results">
</picture>

## Sommaire

- [Prise en main](#prise-en-main)
- [Fonctions](#fonctions)
- [Confidentialité et sécurité](#confidentialité-et-sécurité)
- [Limites](#limites)
- [Développement](#développement)

## Prise en main

L'exécutable se construit depuis les sources (voir [Développement](#développement)).

1. Double-cliquer sur `Cachet.exe`. Le navigateur s'ouvre sur <http://127.0.0.1:47821/>.
2. Coller des en-têtes, ouvrir un fichier `.eml` ou `.msg`, ou glisser le fichier sur `Cachet.exe`.
3. Mettre l'adresse en favori. Après une première ouverture, elle fonctionne dans ce navigateur même si l'application est arrêtée ; seul le contrôle DNS demande qu'elle tourne.

L'application n'a pas de fenêtre : le bouton marche/arrêt du menu la ferme. Si le port 47821 est pris par un autre programme, elle essaie les suivants, jusqu'à 47825, et l'adresse change. L'exécutable n'est pas signé : Windows SmartScreen peut demander une confirmation.

| Option | Effet |
|---|---|
| `Cachet.exe message.eml` | ouvre directement ce message (25 Mo au plus) |
| `--port <numéro>` | impose le port d'écoute |
| `--no-open` | écrit l'adresse sans ouvrir le navigateur |

## Fonctions

| Vue | Contenu |
|---|---|
| En-têtes | Champs regroupés, dans l'ordre d'origine ou bruts, avec les anomalies en marge et l'explication de chaque champ |
| Constats | Usurpation (nom trompeur, sosie, `Reply-To` détourné), authentification, acheminement, contenu ; chacun avec sa preuve et l'explication anodine possible |
| Authentification | SPF, DKIM, DMARC, ARC et codes Microsoft 365, avec l'alignement sur le `From` |
| Trajet | Schéma des serveurs, chiffrement, attentes et limite de confiance |
| Liens et fichiers | Liens trompeurs, pièces jointes à risque, empreintes SHA-256 |
| Indicateurs | Indicateurs neutralisés, export CSV |

- **Le fil.** Chaque constat, résultat, saut ou indicateur est relié par un trait à l'en-tête d'où il vient, affiché à côté. En dessous de 1280 px de large, un lien ouvre le champ.
- **Collage tolérant.** Les en-têtes sont retrouvés dans une page web, « Afficher l'original » de Gmail, une citation, un tableau, du JSON (Gmail, Microsoft Graph) ou un texte aux retraits perdus. Chaque adaptation est annoncée.
- **Vérifications.** L'empreinte DKIM du corps est contrôlée hors ligne. À la demande, le DNS permet de recalculer SPF et la signature DKIM, et de lire la politique DMARC.
- **Rapports.** Copie, Markdown, JSON ou impression.
- **Autour.** Comparaison de deux messages, lexique, page « Comprendre » avec simulateur DMARC.
- **Interface.** Anglais par défaut, français au choix ; thèmes clair, sombre, sépia et contraste élevé.

## Confidentialité et sécurité

- Le message reste en mémoire. Seuls les réglages, le thème et la langue sont conservés, dans le navigateur.
- Le DNS n'est interrogé qu'au clic.
- L'application n'écoute que sur `127.0.0.1`, vérifie l'en-tête `Host` et refuse les appels d'autres sites.
- La politique de sécurité de contenu (CSP) interdit toute ressource externe : un message hostile ne peut rien charger.

## Limites

- « Aucun signe notable » ne veut pas dire « sûr » : un compte compromis passe tous les contrôles.
- Les résultats SPF, DKIM et DMARC de la vue Authentification sont ceux qu'a notés le serveur de réception. La limite de confiance est déduite ; déclarer ses passerelles dans les réglages l'affine.
- Le contrôle DNS porte sur l'état actuel des enregistrements, pas sur celui du jour de réception.
- Hors DNS, le domaine organisationnel vient de la Public Suffix List embarquée. Le contrôle DNS suit la remontée d'arbre de la RFC 9989.
- Un fichier `.msg` ne livre que ses en-têtes, pas son corps.

## Développement

Prérequis : Windows, Node.js 22.17 ou plus récent, Rust stable avec la chaîne MSVC.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1   # produit dist\Cachet.exe
```

| Chemin | Rôle |
|---|---|
| `web/src/lib/core/` | Moteur d'analyse en TypeScript pur, sans DOM ni réseau |
| `web/src/lib/ui/`, `web/src/routes/` | Interface SvelteKit 3, Svelte 5, Tailwind 4 |
| `web/src/lib/i18n.svelte.ts` | Langue ; chaque texte s'écrit `L('English', 'Français')` là où il sert |
| `app/` | Exécutable Rust (Axum, Hickory DNS) qui embarque `web/build` |
| `docs/` | Images de cette page |

Identité visuelle : les couleurs des quatre thèmes et les animations sont dans `web/src/app.css`. Le violet d'oblitération désigne l'outil (menu, liens, fil) ; rouge, orange, ambre, bleu et vert sont réservés aux niveaux des constats. Les animations se coupent si le système demande de les réduire.

Depuis `web/` :

```powershell
npm run dev                                  # interface seule
npm run check; npm run lint; npm test        # types, style, tests unitaires
npm run test:e2e                             # bout en bout, contre dist\Cachet.exe
```

Depuis `app/` :

```powershell
cargo test
cargo clippy --all-targets -- -D warnings
```

Le logo vient de `web/static/icon.svg`. S'il change, `node web/make-icon.mjs` refait `app/icon.ico`.
