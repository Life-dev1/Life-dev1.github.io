# yusan.me

Personal portfolio for Yusan Wong, served by GitHub Pages at https://yusan.me.
The research notebook (repo `research-notebook`) is served at https://yusan.me/research-notebook/.

Edit `index.html` / `style.css`, commit and push to `main` to update the site.

## /learn

The daily Knowledge Doomscroll lives at https://yusan.me/learn/. Public card
data is in `learn/cards.json` (no private learned/saved state). After adding
cards there, regenerate the feed, dated digests, card pages, category
archives, RSS and sitemap with:

```sh
python3 scripts/generate_learn.py --root .
```
