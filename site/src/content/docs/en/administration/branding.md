---
title: Branding
description: Give Kanop your organisation's name, colour, sign-in message, logos and favicon from a folder on the server.
---

Whoever deploys Kanop can give it the organisation's name, colour and logos. The branding comes from files in a
folder on the server and applies to the whole instance, for every user, before and after sign-in. Without a folder,
Kanop keeps its own look.

| Setting | Where it shows |
| --- | --- |
| Product name, 1 to 40 characters on one line | the browser tab, the header logo label, the sign-in and registration pages, messages that name the product, emails, the comment Kanop leaves on pull and merge requests |
| Brand colour, `#rrggbb` | buttons, links, the active tab and badges, in both themes |
| Sign-in message, plain text up to 500 characters | under the sign-in title, with its line breaks; addresses are not turned into links |
| Logo for dark backgrounds | the header, which is always dark, and the sign-in page in the dark theme |
| Logo for light backgrounds | the sign-in page in the light theme, and emails when it is a PNG; without it, the logo for dark backgrounds |
| Favicon | the browser tab |

State colours, the colours of features and tasks, fonts and custom CSS cannot be changed.

## Set up the folder

```text
/etc/kanop/branding/
  branding.json
  logo-dark.svg      (or logo-dark.png)
  logo-light.png     (or logo-light.svg, optional)
  favicon.png        (optional)
```

`branding.json` holds the texts. Every key is optional, and a missing key or `null` keeps Kanop's default:

```json
{
  "productName": "Acme Payments",
  "brandColor": "#0a7d4f",
  "loginMessage": "Sign in with your company account.\nQuestions: it-help@example.org"
}
```

1. Create the folder and its files on the server that runs Kanop.
2. Set `KANOP_BRANDING_DIR` to its path, for example `/etc/kanop/branding`.
3. Restart Kanop. The folder is read at startup only, so every change needs a restart.

With the [compose file](/en/administration/existing-postgresql/#docker-compose), add the variable and a
read-only mount to the `kanop` service, then run `docker compose --env-file /etc/kanop/kanop.env up -d`. The
files must be readable by uid 10001, the account of the image.

```yaml
services:
  kanop:
    environment:
      KANOP_BRANDING_DIR: /run/kanop/branding
    volumes:
      - /etc/kanop/branding:/run/kanop/branding:ro
```

Keep the folder in version control with the rest of your deployment. The branding cannot be changed from the
web application, the REST API or MCP.

Each item is checked on its own. A refused file or setting keeps Kanop's default while the others still apply,
and Kanop logs a warning that names the item and the reason, never the content. Kanop always starts, even when
the folder is missing or unreadable.

## Check it in Kanop

Administrators see the folder as Kanop read it in **Settings → Instance → Branding**. The page is read-only:
check it after every restart that follows a change.

![Branding page: each item with its source file, the derived colours, the set-up steps, and the light preview of the header and the sign-in card](../../../../assets/screenshots/en/light/branding.png)

It shows:

- each item, taken from the folder or Kanop's default, with its file and the reason a file was refused;
- the keys of `branding.json` that Kanop does not read, such as a misspelt one;
- the colours derived from the brand colour;
- a preview of the header, a page and the sign-in card in the light and the dark theme;
- the folder path and how to set it up.

## Colours

Buttons keep the brand colour, with white or black text, whichever is readable on it. Every other use is
checked against WCAG AA: 4.5:1 for links and active text on light and dark backgrounds, 3:1 for the active tab
underline in the header. A variant that does not pass is made darker or lighter until it does. The
**Derived colours** card lists each variant with its contrast and says whether it was adjusted.

## Emails

Every email uses the product name. The subject starts with `[<name>]`, the sender shows the product name
while the address stays `KANOP_MAIL_FROM`, and the signature reads `<name> · <KANOP_PUBLIC_URL>/`.

When the logo for light backgrounds is a PNG, emails carry a copy at the top, scaled down to fit 480 × 96
pixels. Otherwise, or when that copy is still over 100 KB, emails are plain text; in the second case Kanop
logs a warning, and the pages still show the logo. Links in the HTML part of an email lead only to pages of
this instance: any other address, for example in a comment, stays plain text. See
[Mail](/en/administration/mail/).

## Files

- Logos: `logo-dark` and `logo-light`, PNG or SVG, one file each. Favicon: `favicon.png`, ideally a square of
  32 × 32 pixels or more.
- 512 KB per file, 2048 × 2048 pixels at most for a PNG. `branding.json` is 16 KB at most, in UTF-8.
- Kanop reads the type from the content, not from the file name. JPEG, WebP and ICO are refused.
- A PNG is encoded again without its metadata, and scaled down to 1024 pixels on its longer side for a logo,
  256 for the favicon. The result must still be 512 KB at most, so a PNG that only stays small thanks to a
  special encoder, such as black and white noise, is refused.
- An SVG is cleaned when it is read: scripts, event handlers, external links and references, embedded images,
  animations and `foreignObject` are removed. An SVG with a DOCTYPE line is refused: export it again without
  one, or delete that line.
- An SVG that is too costly to draw is refused, with the reason: thousands of elements, `use` elements that
  copy other `use` elements, or heavy filters.

The product name and the sign-in message need at least one visible character, and must not hold invisible
characters that could reorder or hide text, for example in the sender name of an email. Emoji sequences and
scripts such as Persian are accepted.

## API, MCP and command line

`GET /api/v1/branding` and the logo and favicon files are public, so the sign-in page can show them. Without a
folder, they return Kanop's defaults. Administrators read the folder as Kanop read it
with `GET /api/v1/admin/branding`, see the [REST API](/en/api/rest/#resources), or with the MCP tool
`check_branding_folder`, which also lists the refused files and the unknown keys. The MCP tool `get_branding`
gives the public branding to any user, and so does the [command-line client](/en/api/cli/):

```bash
kanop branding get
```
