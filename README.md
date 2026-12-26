<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo-light.svg" alt="Cachet" height="72">
  </picture>
</p>

<p align="center">An email header reader in a single HTML page.</p>

<p align="center">
  <a href="https://me02329.github.io/Cachet/"><strong>Open Cachet</strong></a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#what-cachet-shows">Features</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#limits">Limits</a> ·
  <a href="#development">Development</a>
</p>

Does an email look suspicious? Paste its headers: Cachet explains where it came from, which servers it crossed and what is wrong with it. Each finding is tied to the header that proves it, with the harmless explanation when there is one. The analysis runs in your browser, and the message is not sent anywhere.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/findings-dark.png">
  <img src="docs/findings-light.png" alt="Findings view: a fake supplier, with the DMARC failure linked by a line to the Authentication-Results header">
</picture>

## Getting started

**Online**: open <https://me02329.github.io/Cachet/>.

**Offline**: on that page, click "Download", then double-click `Cachet.html`. It is the same application in a single file, with nothing to install and no connection needed. You can move it, copy it to a USB stick or pass it on.

Then:

1. Paste the headers or the whole message, or drop an `.eml` or `.msg` file on the page (25 MB at most). "Where to find them" gives the steps for Outlook, Gmail, Thunderbird and Apple Mail.
2. Read the conclusion, then the findings.
3. Close the tab: the message goes with it.

No message at hand? "Try an example" offers several.

Prefer the `.eml` file to copy and paste: only the original file lets Cachet check that the body has not been modified.

## What Cachet shows

| View | Content |
|---|---|
| Headers | Every field, grouped, in original order or raw, with its explanation and anomalies |
| Findings | The signs found, from most to least serious |
| Authentication | SPF, DKIM, DMARC, ARC and Microsoft 365 results, compared with the displayed domain; body integrity |
| Route | Servers crossed, encryption, delays, and the boundary between what the sender claims and what your server saw |
| Links and files | Links and the addresses they hide, attachments and their SHA-256 hashes |
| Indicators | IP addresses, domains, email addresses and links, defanged, to copy or export as CSV |

**Among the things it detects**

- A misleading sender: a display name containing another address, a DMARC failure.
- A lookalike domain in the sender, the reply address or a link: a changed letter (`supplier-betta`), a character from another alphabet, a borrowed name (`acme-nord-support`).
- A misleading link: text announcing another site, or an address encoded in Base64, hexadecimal or ROT13.
- A risky attachment: program, macro, web page, misleading name.
- A request for money or access, made under urgency or secrecy.
- Inconsistent authentication results, dates or routes.

**Around the analysis**

- Pasting is forgiving: web page, quoted text, table, Gmail or Microsoft Graph JSON, lost indentation. Each adaptation is reported.
- The report can be copied, printed, or saved as Markdown or JSON.
- "Compare" puts two messages side by side, "Glossary" explains the fields, and "Learn" introduces authentication with a DMARC simulator.
- "Analysis settings" lets you declare your mail gateways and the domains whose lookalikes you want to catch.
- The interface is in English or French, with four themes: light, dark, sepia and high contrast.

## Privacy

- The message stays in memory, in the tab. The browser keeps only the theme, the language and the analysis settings.
- The page sends no data. Its content security policy (CSP) forbids connections and external resources, so a hostile message cannot load anything.
- Online, GitHub sees the visit to the page, as with any site, but not the message. To avoid that, use the downloaded file.

## Limits

- "No notable sign" does not mean "safe". A hacked account, or a domain bought by a fraudster, can pass every authentication check.
- Cachet reads the SPF, DKIM and DMARC results written by the receiving server. It does not recompute them, as that would require DNS queries.
- The trust boundary in the route is inferred. Declaring your gateways makes it more accurate.
- Requests under pressure are found by keywords, in French and English. They are a hint, not proof.
- Only the headers are read from an `.msg` file.
- The domain suffix list is built into the file: an old copy may split a recent domain incorrectly.

**Browsers.** Tested with Chromium (Chrome, Edge), Firefox and WebKit (Safari's engine), from 320 to 1920 px wide. Browsers older than 2023 may not work. On a phone, prefer the online version: file previews do not always run HTML pages.

## Development

Requires Node.js 22.17 or later. From `web/`:

```sh
npm ci
npm run dev                  # development server
npm run check                # types
npm run lint                 # style
npm test                     # unit tests
npm run build                # writes build/index.html, the complete file
```

On Windows, `scripts\build.ps1` builds the file and copies it to `dist\Cachet.html`. The end-to-end tests open that file directly; on other systems, copy `web/build/index.html` there by hand.

```sh
npx playwright install       # once
npm run test:e2e
```

| Path | Role |
|---|---|
| `web/src/lib/core/` | Analysis engine, with no DOM or network access |
| `web/src/lib/core/fixtures/` | Fictional emails with a known answer, which Cachet's verdict is tested against |
| `web/src/lib/ui/`, `web/src/routes/` | Interface: SvelteKit 3, Svelte 5, Tailwind 4 |
| `web/src/lib/i18n.svelte.ts` | Languages; each text is written `L('English', 'Français')` where it is used |
| `web/src/app.css` | Themes and animations |
| `web/src/app.html` | Base page, icon and theme selection at startup |
| `web/e2e/` | End-to-end and accessibility tests |

In the themes, purple stands for the tool itself (menu, links, connecting line); red, orange, amber, blue and green are reserved for finding levels.

**Publishing.** GitHub Actions checks each pull request in all three engines. Merging into `main` puts the page online. A `v1.2.3` tag creates a [release](../../releases) with `Cachet.html` and its SHA-256 hash.

## License

[MIT](LICENSE). The built file also embeds Svelte, SvelteKit and tldts (MIT), Lucide icons (ISC), the Public Suffix List (MPL 2.0) and the IBM Plex and Barlow Condensed fonts (SIL OFL 1.1).
