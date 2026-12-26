<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo-light.svg" alt="Cachet" height="72">
  </picture>
</p>

<h3 align="center">Paste an email header. See who really sent it.</h3>

<p align="center">
  <a href="https://me02329.github.io/Cachet/"><strong>Open Cachet</strong></a> ·
  <a href="https://github.com/me02329/Cachet/releases/latest">Download</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#limits">Limits</a> ·
  <a href="#development">Development</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/findings-dark.png">
  <img src="docs/findings-light.png" alt="Summary of a fake supplier message: strong signs of spoofing, with the DMARC failure linked by a line to the header that proves it">
</picture>

Cachet turns raw email headers into a clear answer: where the message came from, what was verified and what looks wrong. Every finding points to the exact line that proves it, and gives the harmless explanation when there is one.

It is a single HTML page. It works offline, needs no account, and your message never leaves your browser.

## Try it

1. Open <https://me02329.github.io/Cachet/>.
2. Paste the headers, or drop `.eml`, `.msg`, `.emlx` or `.mbox` files. No message at hand? Pick one of the examples.
3. Read the conclusion, then click a finding to see its proof.

The page explains where to find the headers in Outlook, Gmail, Thunderbird and Apple Mail. Prefer the original file to copy and paste: only a file lets Cachet check that the body was not modified.

## What you get

### The path, and where trust begins

What the sender claims is kept apart from what your own servers observed. A button also checks the source IP, the DKIM signature, SPF and DMARC in the DNS.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/route-dark.png">
  <img src="docs/route-light.png" alt="Diagram of the route of a message, split between what the sender claims and what the recipient observed">
</picture>

### Two messages, face to face

Put a doubtful message next to a genuine one. What deserves a look is highlighted; what changes with every message stays grey.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/compare-dark.png">
  <img src="docs/compare-light.png" alt="Headers of two messages lined up, with the differences highlighted">
</picture>

### A course to do it yourself

Six questions to ask any message, how to check a source IP, the signs to spot and when they are perfectly normal. Then five messages to judge.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/learn-dark.png">
  <img src="docs/learn-light.png" alt="First page of the course, with the six questions">
</picture>

### And also

- **Detection**: lookalike domains, misleading names and links, diverted replies, forged results, risky attachments, requests made under pressure.
- **Tabs**: one per message, side by side if you like, in the order you choose.
- **Indicators**: IP addresses, domains, links and hashes, defanged or not, as CSV, JSON or text.
- **Formats**: attached emails open in their own tab; PGP and S/MIME content is reported, but its signatures are not verified.
- **Report**: copy it, print it, or save it as Markdown or JSON.
- **Interface**: English and French; light, dark, sepia and high contrast themes; from phone to large screen.

## Which version?

|               | Online page          | `Cachet.html`        | `Cachet.exe`                       |
| ------------- | -------------------- | -------------------- | ---------------------------------- |
| Install       | Nothing              | Nothing, one file    | Nothing, one file, Windows only    |
| Works offline | No                   | Yes                  | Yes                                |
| DNS check     | Cloudflare or Google | Cloudflare or Google | Your own DNS, Cloudflare or Google |

All three show the same page. `Cachet.exe` serves it on your computer only, which helps when the network blocks public DNS services. You can also drop a message file on its icon. It is not signed, so Windows may ask you to confirm the first launch; [releases](https://github.com/me02329/Cachet/releases/latest) list the SHA-256 hashes. To stop it, use "Tools", then "Quit Cachet".

## Privacy

- **The message stays in the tab.** Close it and the message is gone. The browser keeps only the theme, the language and the settings.
- **Nothing is sent until you press "Check in the DNS".** Then only domain names and the public source IP are looked up, never the message. The names are listed above the button; SPF and DMARC records can lead to a few more. The DNS service sees your IP address, and the owner of a domain can see that someone is asking.
- **Everything else is blocked.** The content security policy of the page allows no other connection and no external resource, so a hostile message cannot load anything.

GitHub sees the visit to the online page, as with any site. The downloaded file avoids that.

## Limits

- "No notable sign" does not mean "safe". A hacked account, or a domain bought by a fraudster, passes every check.
- A sign is not proof either. Forwarding, mailing lists and mailing platforms look suspicious for good reasons.
- Without the DNS check, Cachet reads the results written by the receiving server. With it, Cachet uses the records of today, which may have changed since.
- The line between claimed and observed is inferred. Declaring your mail gateways in the settings makes it more accurate.
- Requests made under pressure are found by keywords, in English and French.
- Only the headers of `.msg` files are read. Files are limited to 25 MB each.

Tested with Chromium (Chrome, Edge), Firefox and WebKit (the engine of Safari). Browsers older than 2023 may not work.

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

On Windows, `scripts\build.ps1` builds `dist\Cachet.html`. Add `-Exe` to build `dist\Cachet.exe` too, which needs [Rust](https://rustup.rs). On other systems, copy `web/build/index.html` to `dist/Cachet.html`. The end-to-end tests open the files in `dist`:

```sh
npx playwright install       # once
npm run test:e2e
```

| Path                                 | Role                                                         |
| ------------------------------------ | ------------------------------------------------------------ |
| `web/src/lib/core/`                  | Analysis engine, with no DOM or network access               |
| `web/src/lib/ui/`, `web/src/routes/` | Interface: SvelteKit 3, Svelte 5, Tailwind 4                 |
| `web/e2e/`                           | End-to-end and accessibility tests                           |
| `app/`                               | Optional Windows program, in Rust, that serves the same page |

Texts are written `L('English', 'Français')` where they are used. The example messages are fictional.

## License

[MIT with the Commons Clause](LICENSE). You may use Cachet, at work too, change it, fork it and share it for free. You may not sell it, nor a paid product or service that is essentially Cachet.

The page embeds Svelte, SvelteKit and tldts (MIT), Lucide icons (ISC), the Public Suffix List (MPL 2.0) and the IBM Plex and Barlow Condensed fonts (SIL OFL 1.1), which keep their own licenses.
