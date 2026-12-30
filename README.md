# Leica GSI Reader & Converter

A client-side web application for reading **Leica Geosystems `.GSI`** folders and files (**GSI-8** and **GSI-16**), inspecting decoded surveying measurements, converting them to **`.CSV`** or **`.TXT`**, and safely creating edited **`.GSI`** files without modifying your original field data.

> **Privacy & Data Safety:** Everything runs 100% locally in your browser. Your surveying files are never uploaded to any server, and original `.GSI` files on disk are never modified.

## Features

- **Folder & Multi-File Reading:** Open an entire `.GSI` folder, select multiple files, or drag and drop folders/files directly onto the page.
- **Total Station & Digital Level Support:** Automatically detects instrument category and equipment model (e.g., `TS10 3"` from `WI 47`, or `LS15`/`DNA03` from `WI 13`), decodes units (meters to 1 mm / 0.1 mm / 0.01 mm, feet, gon, degrees, sexagesimal DMS `DDD°MM'SS.s"`, mils), and supports both **GSI-8** and **GSI-16**.
- **Interactive Views:**
  - **Parsed Table:** Sortable, searchable, sticky-header table with row-type filtering (`Measurements WI 11` / `Headers WI 41`).
  - **CSV / TXT Preview:** Formatted `.CSV` and `.TXT` output (`Aligned Columns`, `Tab-delimited`, or `Semicolon`).
  - **Raw GSI Inspector:** Color-coded GSI words with hover tooltips showing Word Index, unit, and decoded value.
- **Export Options:** Download single or batch `.CSV` / `.TXT` files (separate or combined), copy to clipboard, or download `<name>-Edited.GSI` from the Preview tab.

## Safe Read-Only & `.GSI` Editing Workflow

> [!CAUTION]
> **Editing `.GSI` files must be handled with extreme caution — data manipulation must be avoided at all costs.**
> Only perform legitimate, verifiable corrections (such as fixing a mistyped Point ID or target/instrument height), verify all changes carefully before use, and always preserve the untouched original raw `.GSI` field file.

1. Loaded files open **Read-Only** to prevent accidental clicks from modifying original measurements.
2. Click **Edit GSI** and confirm the caution pop-up to create a temporary **`<name>-Editing`** tab in the left sidebar.
3. Edit values directly in the table or in the `.CSV` / `.TXT` text editor, then click **Save** (or press `Cmd+S` / `Ctrl+S`).
4. Saving converts **`<name>-Editing`** into a read-only **`<name>-Preview`** tab, where you can review everything and click **Download `<name>-Edited.GSI`**.
5. To edit again, click **Edit GSI** on the preview tab.

## Option 1: Single-File Offline HTML (No Fork / No Clone Required)

If you want to run the tool locally on your computer without forking or cloning this repository:

1. Download **[Leica-GSI-Converter-Standalone.html](Leica-GSI-Converter-Standalone.html)** directly (open the file on GitHub and click the **Download raw file** button, or click **Offline HTML** on the live GitHub Pages site).
2. Double-click `Leica-GSI-Converter-Standalone.html` to open it in any modern browser (Chrome, Edge, Safari, Firefox).
3. All HTML, CSS, and JavaScript are bundled inside that single file — it works 100% offline with zero dependencies.

## Option 2: Running from Source Locally

Clone or download the repository and open `index.html` in any modern browser — no build tools or server required.

## Option 3: Deploying to GitHub Pages

This repository includes a ready-to-use GitHub Actions workflow at `.github/workflows/deploy-pages.yml` that publishes the web app files (`index.html`, `styles.css`, `gsi-parser.js`, `app.js`, `Leica-GSI-Converter-Standalone.html`, `.nojekyll`) to GitHub Pages.

1. Create a new repository on GitHub and push this folder to the `main` branch:
   ```bash
   git init
   git branch -M main
   git add index.html styles.css gsi-parser.js app.js Leica-GSI-Converter-Standalone.html README.md LICENSE .gitignore .nojekyll .github
   git commit -m "Initial commit: Leica GSI Reader & Converter"
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
   *(If you do not want to upload your local `.GSI` sample files to GitHub, leave them untracked or add `*.GSI` to `.gitignore`.)*
2. On GitHub, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push to `main` (or trigger the workflow manually under **Actions → Deploy Leica GSI Converter to GitHub Pages → Run workflow**).
5. Your live app will be available at `https://<your-username>.github.io/<your-repo>/`.

## Project Structure

```text
├── .github/
│   └── workflows/
│       └── deploy-pages.yml   # GitHub Pages auto-deploy workflow
├── .gitignore                 # Ignores OS/editor junk & generated exports
├── .nojekyll                  # Disables Jekyll processing on GitHub Pages
├── LICENSE                              # GNU General Public License v3.0
├── README.md                  # Documentation & deployment guide
├── index.html                           # Main webpage structure & caution modal
├── styles.css                           # Application styling
├── gsi-parser.js                        # Leica GSI-8/16 parser, encoder & CSV/TXT exporter
├── app.js                               # UI state, read-only/editing/preview workflow
└── Leica-GSI-Converter-Standalone.html  # Single-file offline bundle (download & open directly)
```

## License

GNU General Public License v3.0 (GPL-3.0) — see [LICENSE](LICENSE).
