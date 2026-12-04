# Mike Rechkemmer portfolio

The `site` directory contains the public HTML, CSS, scripts, and media. The offline editor runs on your computer and writes edits directly to those files. The editor needs Node.js and a browser. It uses no package installs or internet services to edit and save.

## Edit your portfolio

1. Double-click `Start editor.cmd` on Windows, or run `node editor.mjs` in this folder, and open [the editor](http://127.0.0.1:4173/). Keep the command window open while editing.
2. Select the page to edit. Click text to rewrite it, or select an image or link and use the toolbar. On the homepage, select a portfolio card and use **Duplicate project** to start a new card with the same layout and categories.
3. Click **Save page**. Open the [visitor preview](http://127.0.0.1:4173/site/) to check the saved page with its normal navigation, video, and filters.
4. Commit and push the files you changed in `site/`. The editor and its server are separate from the files GitHub Pages publishes.

The editor supports text, links, image replacement, and duplicating a portfolio card. Page layouts and category definitions are edited in HTML. External links and embedded services still require internet access when visited.

## Publish to GitHub Pages

1. Push this project to a GitHub repository on the `main` branch. GitHub Free requires a public repository for Pages.
2. In GitHub, select **Settings → Pages → Build and deployment → Source → GitHub Actions**. Run **Publish portfolio** from the Actions tab if the initial push preceded that setting.
3. Verify the GitHub Pages preview. Configure the custom domain in GitHub Pages and Cloudflare only after the preview passes.

Keep the original WordPress archive, database, and credentials outside this project. The one-time migration script requires Cheerio in the ignored `.migration/` directory and is separate from daily editing. Rerunning that script overwrites edited HTML.
