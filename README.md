# Fuse & Sigil - GitHub Pages site

Static page for Fuse & Sigil by Drake McTine / McTine Games: playable game embed plus a searchable upgrade database. No build step and no external dependencies.

## Publish on GitHub Pages

1. Create a new public GitHub repository named `fuse-and-sigil` (under the `thyagoct` account).
2. Push the contents of this folder to the repository root:

   ```bash
   cd site
   git init
   git add .
   git commit -m "Fuse and Sigil page v1.0.2"
   git branch -M main
   git remote add origin https://github.com/thyagoct/fuse-and-sigil.git
   git push -u origin main
   ```

3. On GitHub, open the repository, then Settings, then Pages. Under "Build and deployment", choose "Deploy from a branch", branch `main`, folder `/ (root)`, and save.
4. After a minute the page is live at https://thyagoct.github.io/fuse-and-sigil/

## Updating the game

Replace the `game/` folder with the contents of the new web build zip (index.html at the root of `game/`), commit and push. The database lives in `data.js`; regenerate it from the reference document when upgrades change.

## Local preview

The game uses ES modules, so serve over HTTP instead of opening the file directly:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/
