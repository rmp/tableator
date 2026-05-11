# Table Styler — Google Workspace Add-on for Docs

A Google Workspace add-on that applies consistent styling to tables in any Google Doc.

## Features

- **Borders**: line colour and line width (Apps Script applies these uniformly across the table — per-edge control is not exposed by the Docs API).
- **Heading row**: font family, size, colour, fill, bold — applied to row 0 when "Treat first row as heading" is on.
- **Content cells**: font family, size, colour, fill.
- **Alternating rows**: toggleable zebra striping with separate colours for even and odd data rows. The heading row is unaffected.
- **Presets**: save, load, and delete named style presets per user (stored in `PropertiesService.UserProperties`).
- **Scope**: apply to the table at the cursor, or to every table in the document.

## Architecture

This is a **Google Workspace Add-on** (not a legacy Editor Add-on). The distinction matters for two reasons:

1. **Personal install scope**. Workspace Add-on test deployments install once for your Google account and appear in every Doc you open, persistently. Legacy Editor Add-on test deployments only attach to a single test document.
2. **Entry point**. The add-on shows up in the right-hand side panel of Google Docs (not under the Extensions menu). Clicking the icon opens a small CardService homepage card with an "Open Table Styler" button; that button launches the HTML sidebar with the full UI.

The HTML sidebar itself is conventional `HtmlService` — used for the rich controls (native colour pickers, font dropdowns) that `CardService` doesn't provide.

## Project layout

```
table-styler/
├── appsscript.json     # Manifest: Workspace Add-on declaration, OAuth scopes
├── Code.gs             # Server-side: homepage card, sidebar host, styling logic
├── Sidebar.html        # Sidebar markup
├── Stylesheet.html     # Sidebar CSS (included via scriptlet)
├── JavaScript.html     # Sidebar JS (included via scriptlet)
└── README.md
```

OAuth scopes requested:

- `https://www.googleapis.com/auth/documents.currentonly` — read/write only the document the add-on is invoked from. Lowest-privilege scope for Docs.
- `https://www.googleapis.com/auth/script.container.ui` — required to show a sidebar.

Both are **non-sensitive scopes**. No OAuth verification, no "Google hasn't verified this app" warning, no CASA assessment — for personal install or for Marketplace publication.

## Install for personal use (no Marketplace, no review)

For having the add-on available in every Doc you open with your own account:

1. Install [clasp](https://github.com/google/clasp) (`npm install -g @google/clasp`) and run `clasp login`.
2. From this directory:
   ```bash
   clasp create --type standalone --title "Table Styler"
   clasp push
   clasp open
   ```
3. In the Apps Script editor that opens: **Deploy → Test deployments → Install**.
4. Click **Done**. There's no document picker — Workspace Add-on test deployments install for your account globally.
5. Open any Google Doc. The Table Styler icon appears in the right-hand add-on panel. First click prompts for OAuth consent (one time only — no verification screen because all scopes are non-sensitive).

To uninstall later, return to **Deploy → Test deployments** and remove the deployment. This removes it from every Doc.

## Publishing to the Google Workspace Marketplace

For distribution beyond your own account, you have three paths.

### Public listing (full review)

1. **Link a standard GCP project to the script.** Apps Script editor → **Project Settings → Google Cloud Platform (GCP) Project → Change project**, then paste the project number.
2. **Configure the OAuth consent screen** in the Cloud project. User type: **External**. Add the scopes from `appsscript.json` (both non-sensitive). Add app icon (120×120 PNG), homepage URL, privacy policy URL, terms of service URL — all three URLs are mandatory.
3. **Enable the Google Workspace Marketplace SDK** in the Cloud project (APIs & Services → Library).
4. **Create a versioned add-on deployment.** Editor: **Deploy → New deployment → Add-on**. Note the version number.
5. **Configure the Marketplace SDK listing.**
   - App configuration: Google Workspace Add-on → Docs → paste the script ID and the deployment version.
   - Store listing: name, descriptions, category (Productivity), screenshots (≥1 at 1280×800), 220×140 banner, support URL.
   - Distribution: public.
6. **App review.** With only non-sensitive scopes, this is the lightweight track — typically a few business days. No CASA assessment required.
7. **Publish.** Listing appears at `https://workspace.google.com/marketplace/app/...`.

### Private domain listing (lightweight)

Same flow as above, but in step 5 set distribution to your Google Workspace domain only. No public review — your domain admin approves the listing, and the add-on appears only to users in your organisation.

### Domain-wide install by admin (no Marketplace listing)

If you have Workspace admin access (or a cooperative admin), the admin can install the add-on directly from the Marketplace SDK configuration without ever creating a public listing. From the admin console: **Apps → Google Workspace Marketplace apps → Add app → Install internal app**.

For the latest authoritative steps see Google's docs at `developers.google.com/workspace/marketplace/how-to-publish`. The Marketplace SDK UI shifts occasionally — verify before each release.

## Notes on implementation choices

- **DocumentApp, not the Docs REST API.** Avoids needing an API key or service account and keeps the add-on entirely self-contained. Cost: per-cell borders aren't exposed by `DocumentApp`. The Docs REST API supports them via `UpdateTableCellStyleRequest`, but switching would force a scope upgrade to `auth/documents` (full Drive-wide Docs access) and pull you into OAuth verification.
- **CardService card as the entry point** — minimal by design. The card exists only as a launcher; the real UI is the HTML sidebar. This is the standard Workspace Add-on pattern for editor surfaces where you need richer widgets than `CardService` provides (notably colour pickers).
- **Text styling** is applied by walking `PARAGRAPH`/`LIST_ITEM` children of each cell and calling `setAttributes` both on the element (so empty paragraphs adopt the font) and on the text range (so existing content updates). `Text.setAttributes(start, end, attrs)` is inclusive on `end` — hence `len - 1`.
- **Zebra indexing** counts data rows only. With "Treat first row as heading" enabled, the row immediately below the heading is data index 0 (even).
- **Presets** are per-user, stored in `PropertiesService.getUserProperties()` as a single JSON blob keyed by preset name.

## Suggested enhancements

- Per-edge border control via the Docs REST API (requires scope upgrade and OAuth verification).
- Document-level default preset stored in `DocumentProperties`, so a doc carries its style with it.
- Import/export presets as JSON.
- Replace the placeholder `logoUrl` in `appsscript.json` (currently the generic Apps Script icon) with a project-specific 96×96 PNG hosted somewhere publicly accessible.
