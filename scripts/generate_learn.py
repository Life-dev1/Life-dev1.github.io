#!/usr/bin/env python3
"""Generate the public /learn section for yusan.me from learn/cards.json.

The canonical public data file is <root>/learn/cards.json. It contains only
public card fields (never the private space's learned/saved state). Running
this script regenerates:
  learn/index.html                 doomscroll feed
  learn/<YYYY-MM-DD>/index.html    dated digests
  learn/cards/<slug>/index.html    individual card pages
  learn/<category>/index.html      category archives
  learn/feed.xml                   RSS
  sitemap.xml, robots.txt          site discovery files
"""
import argparse
import hashlib
import html
import json
import re
import shutil
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from email.utils import format_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

SITE = "https://yusan.me"
TZ = ZoneInfo("Asia/Hong_Kong")
CATEGORIES = {
    "technology": "Technology",
    "medicine": "Medicine",
    "healthcare": "Healthcare",
    "science": "Science",
}
REQUIRED = ["id", "title", "hook", "body", "whyItMatters", "takeaway",
            "category", "sourceName", "sourceUrl", "createdAt",
            "teaser", "question", "options", "answer", "set"]
SETS = {"Energy & materials", "Outbreaks & risk", "Food & health"}


def esc(value):
    return html.escape(str(value), quote=True)


def slugify(title, card_id):
    text = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    text = text.lower().replace("'", "")
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    text = re.sub(r"-+", "-", text)[:72].strip("-")
    return f"{text}-{card_id}"


def parse_dt(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def local_date(card):
    return parse_dt(card["createdAt"]).astimezone(TZ).date()


def pretty_date(d):
    return d.strftime("%-d %B %Y")


def load_cards(root):
    path = root / "learn" / "cards.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    cards = data["cards"] if isinstance(data, dict) else data
    seen = set()
    for card in cards:
        missing = [f for f in REQUIRED if not str(card.get(f, "")).strip()]
        if missing:
            raise ValueError(f"card {card.get('id')} missing {missing}")
        if card["id"] in seen:
            raise ValueError(f"duplicate card id {card['id']}")
        seen.add(card["id"])
        if card["category"] not in CATEGORIES:
            raise ValueError(f"card {card['id']} bad category {card['category']}")
        if not card["sourceUrl"].startswith(("https://", "http://")):
            raise ValueError(f"card {card['id']} bad sourceUrl")
        if len(card["options"]) != 3 or card["answer"] not in (0, 1, 2):
            raise ValueError(f"card {card['id']} bad guess options")
        if card["set"] not in SETS:
            raise ValueError(f"card {card['id']} bad set {card['set']}")
        card.setdefault("rare", False)
        card["slug"] = slugify(card["title"], card["id"])
        card["url"] = f"/learn/cards/{card['slug']}/"
        card["date"] = local_date(card).isoformat()
    # Newest day first; ascending id inside the day (a batch can straddle
    # a one-millisecond timestamp split, so do not sort by raw timestamp).
    cards.sort(key=lambda c: c["id"])
    cards.sort(key=lambda c: c["date"], reverse=True)
    return cards


ASSET_V = "1"  # set in main() from learn.css/learn.js content hash


def head(title, description, canonical, og_type="website", extra=""):
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(description)}" />
  <meta property="og:title" content="{esc(title)}" />
  <meta property="og:description" content="{esc(description)}" />
  <meta property="og:url" content="{esc(canonical)}" />
  <meta property="og:type" content="{esc(og_type)}" />
  <meta name="twitter:card" content="summary" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="canonical" href="{esc(canonical)}" />
  <link rel="alternate" type="application/rss+xml" title="Learn — Yusan Wong" href="/learn/feed.xml" />
  <link href="https://api.fontshare.com/v2/css?f[]=zodiak@400,500,700&f[]=switzer@400,500,600&display=swap" rel="stylesheet" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/style.css" />
  <link rel="stylesheet" href="/learn/learn.css?v={ASSET_V}" />
  {extra}
</head>
"""


def header(current="learn"):
    return """<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="wordmark" href="/" aria-label="Yusan Wong, home">Yusan Wong</a>
      <button class="menu-btn" aria-expanded="false" aria-controls="primary-nav" aria-label="Menu">☰</button>
      <nav aria-label="Primary" id="primary-nav">
        <a href="/#work">Work</a>
        <a href="/#background">Background</a>
        <a href="/research-notebook/">Notebook</a>
        <a href="/reviews/">Reviews</a>
        <a href="/learn/" aria-current="page">Learn</a>
        <a href="/#contact">Contact</a>
      </nav>
    </div>
  </header>
"""


def footer():
    return """  <footer class="site-footer">
    <div class="wrap footer-inner">
      <span>© <span id="yr">2026</span> Yusan Wong</span>
      <span class="mono"><a href="/learn/feed.xml">RSS</a> · yusan.me/learn</span>
    </div>
  </footer>
  <script>
    const btn=document.querySelector('.menu-btn'),nav=document.getElementById('primary-nav');
    btn.addEventListener('click',()=>{const open=nav.classList.toggle('open');btn.setAttribute('aria-expanded',open);btn.textContent=open?'✕':'☰';});
    nav.addEventListener('click',e=>{if(e.target.tagName==='A'){nav.classList.remove('open');btn.setAttribute('aria-expanded','false');btn.textContent='☰';}});
    document.getElementById('yr').textContent=new Date().getFullYear();
  </script>
  <script src="/learn/learn.js?v=__ASSET_V__" defer></script>
</body>
</html>
""".replace("__ASSET_V__", ASSET_V)


def card_html(card, heading="h2", actions=True):
    d = pretty_date(local_date(card))
    cat = CATEGORIES[card["category"]]
    action_html = ""
    if actions:
        action_html = f"""
        <div class="learn-actions">
          <button type="button" class="learn-btn primary" data-action="learned" data-id="{card['id']}">Got it</button>
          <button type="button" class="learn-btn" data-action="saved" data-id="{card['id']}" aria-pressed="false">Save</button>
          <button type="button" class="learn-btn" data-action="share" data-url="{SITE}{card['url']}" data-title="{esc(card['title'])}">Share</button>
          <a class="learn-btn" href="{card['url']}">Open card</a>
        </div>"""
    return f"""      <article class="learn-card" id="card-{card['id']}" data-id="{card['id']}" data-category="{card['category']}">
        <p class="label"><a href="/learn/{card['category']}/">{cat}</a> · <a href="/learn/{card['date']}/">{d}</a> · #{card['id']}</p>
        <{heading}><a href="{card['url']}">{esc(card['title'])}</a></{heading}>
        <p class="learn-hook">{esc(card['hook'])}</p>
        <p>{esc(card['body'])}</p>
        <div class="learn-why"><p class="label">Why it matters</p><p>{esc(card['whyItMatters'])}</p></div>
        <p class="learn-takeaway"><span>Takeaway</span>{esc(card['takeaway'])}</p>
        <p class="learn-source">Source: <a href="{esc(card['sourceUrl'])}" rel="noopener noreferrer">{esc(card['sourceName'])}</a></p>{action_html}
      </article>"""


def summary_html(card):
    d = pretty_date(local_date(card))
    return f"""      <article class="learn-summary">
        <p class="label">{CATEGORIES[card['category']]} · {d} · #{card['id']}</p>
        <h2><a href="{card['url']}">{esc(card['title'])}</a></h2>
        <p>{esc(card['hook'])}</p>
        <p class="learn-summary-takeaway">{esc(card['takeaway'])}</p>
      </article>"""


def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".", help="site root containing learn/cards.json")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    global ASSET_V
    h = hashlib.md5()
    for name in ("learn.css", "learn.js"):
        p = root / "learn" / name
        if p.exists():
            h.update(p.read_bytes())
    ASSET_V = h.hexdigest()[:8]
    cards = load_cards(root)
    if not cards:
        raise SystemExit("no cards")
    learn = root / "learn"
    updated = max(local_date(c) for c in cards)
    by_date = defaultdict(list)
    by_cat = defaultdict(list)
    for c in cards:
        by_date[c["date"]].append(c)
        by_cat[c["category"]].append(c)
    dates = sorted(by_date, reverse=True)

    # Remove previously generated card/date/category pages so renamed cards
    # do not leave stale duplicates. cards.json, learn.css and learn.js stay.
    for sub in ["cards", *CATEGORIES, *[d for d in dates]]:
        p = learn / sub
        if p.exists():
            shutil.rmtree(p)
    # Also remove old date dirs no longer present.
    for p in learn.iterdir() if learn.exists() else []:
        if p.is_dir() and re.fullmatch(r"\d{4}-\d{2}-\d{2}", p.name):
            shutil.rmtree(p)

    # --- Main doomscroll ---
    filters = [("all", "All")] + [(k, v) for k, v in CATEGORIES.items()] + [("saved", "Saved"), ("learned", "Learned")]
    filter_html = "\n          ".join(
        f'<button type="button" class="filter-btn{" active" if k == "all" else ""}" data-filter="{k}" aria-pressed="{"true" if k == "all" else "false"}">{v}</button>'
        for k, v in filters)
    archive_links = "\n          ".join(
        f'<li><a href="/learn/{d}/">{pretty_date(datetime.fromisoformat(d).date())}</a> <span>{len(by_date[d])} cards</span></li>'
        for d in dates)
    json_ld = json.dumps({
        "@context": "https://schema.org", "@type": "CollectionPage",
        "name": "Learn — Knowledge Doomscroll", "url": f"{SITE}/learn/",
        "author": {"@type": "Person", "name": "Yusan Wong", "url": f"{SITE}/"},
        "description": "Daily words-only knowledge cards on technology, medicine, healthcare and science, each with its source.",
    })
    deck_data = json.dumps([{
        "id": c["id"], "category": CATEGORIES[c["category"]], "day": c["date"],
        "date": pretty_date(local_date(c)), "url": c["url"], "title": c["title"],
        "teaser": c["teaser"], "question": c["question"], "options": c["options"],
        "answer": c["answer"], "set": c["set"], "rare": bool(c["rare"]),
        "body": c["body"], "why": c["whyItMatters"], "takeaway": c["takeaway"],
        "sourceName": c["sourceName"], "sourceUrl": c["sourceUrl"],
    } for c in cards], ensure_ascii=False).replace("</", "<\\/")
    main_html = head(
        "Learn — daily knowledge cards | Yusan Wong",
        "A daily knowledge doomscroll by Yusan Wong: short, sourced, words-only cards on technology, medicine, healthcare and science. New cards every morning.",
        f"{SITE}/learn/",
        extra=f'<script type="application/ld+json">{json_ld}</script>',
    ) + header() + f"""
  <main id="main">
    <section class="flash-app" aria-label="Daily knowledge flashcards">
      <div class="flash-topbar">
        <div class="flash-top-row">
          <div class="flash-brand">Learn <em>flashcards</em></div>
          <div class="flash-streak" id="flash-streak"></div>
          <button type="button" class="flash-archive-btn" id="flash-archive-btn">Archive</button>
        </div>
        <div class="flash-progress-wrap">
          <div class="flash-progress-track"><div class="flash-progress-fill" id="flash-progress-fill"></div></div>
          <div class="flash-progress" id="flash-progress" aria-live="polite"></div>
        </div>
      </div>
      <div class="flash-deck" id="flash-deck"></div>
      <div class="flash-overlay" id="flash-overlay" role="dialog" aria-label="Card archive" hidden>
        <div class="flash-sheet">
          <h2>Archive</h2>
          <p>Every daily batch stays here. Older batches don’t count toward today’s progress or streak. Your guesses, saves and streak are stored only in this browser on this device.</p>
          <div id="flash-archive-list"></div>
          <button type="button" class="flash-btn flash-close" id="flash-archive-close">Close</button>
        </div>
      </div>
      <div class="flash-toast" id="flash-toast" role="status"></div>
      <script type="application/json" id="flash-data">{deck_data}</script>
    </section>
    <section class="learn-hero">
      <div class="wrap">
        <p class="label">Daily · Technology · Medicine · Healthcare · Science</p>
        <h1>Knowledge, <em>one card at a time.</em></h1>
        <p class="lede">I built this to learn something worthwhile every day — not trivia, but ideas worth knowing, with the mechanism, why it matters, and the source. Guess first, then flip the card: the reveal sticks better when you committed to an answer. New cards land every morning.</p>
        <p class="learn-stats">{len(cards)} cards · Updated {pretty_date(updated)} · <a href="/learn/feed.xml">RSS</a> · <a href="/reviews/">Reviews deep dives</a> · <a href="https://www.instagram.com/reviewer.inc/" rel="noopener noreferrer">@reviewer.inc</a></p>
        <p class="learn-device-note">Your progress is yours: guesses, Save, “Got it” and your streak are stored only in this browser on this device — no account, and nothing syncs to anyone else.</p>
      </div>
    </section>
    <section class="wrap learn-archive">
      <p class="label">Archive by day</p>
      <ul>
          {archive_links}
      </ul>
      <p class="learn-note">Cards are short summaries written to help me learn; each links to its source. Check the source before acting on anything, especially medical claims. Found an error? The source link is the place to start, and I’d rather correct a card than defend it.</p>
    </section>
  </main>
""" + footer()
    write(learn / "index.html", main_html)

    # --- Dated digests ---
    for d in dates:
        day_cards = sorted(by_date[d], key=lambda c: c["id"])
        pretty = pretty_date(datetime.fromisoformat(d).date())
        topics = ", ".join(sorted({CATEGORIES[c["category"]] for c in day_cards}))
        html_doc = head(
            f"Daily learning — {pretty} | Yusan Wong",
            f"{len(day_cards)} sourced knowledge cards for {pretty}: {topics}. Short, words-only learning on technology, medicine, healthcare and science.",
            f"{SITE}/learn/{d}/",
        ) + header() + f"""
  <main id="main">
    <section class="learn-hero compact"><div class="wrap">
      <p class="label"><a href="/learn/">Learn</a> · Daily digest</p>
      <h1>{pretty}</h1>
      <p class="lede">{len(day_cards)} cards across {esc(topics.lower())}. Open any card for the full explanation and source, or scroll the whole feed.</p>
      <p class="learn-stats"><a href="/learn/">← Back to the doomscroll</a></p>
    </div></section>
    <section class="wrap learn-list">
{chr(10).join(summary_html(c) for c in day_cards)}
    </section>
  </main>
""" + footer()
        write(learn / d / "index.html", html_doc)

    # --- Category archives ---
    for cat, label in CATEGORIES.items():
        cat_cards = by_cat.get(cat, [])
        html_doc = head(
            f"{label} knowledge cards | Yusan Wong",
            f"Daily {label.lower()} knowledge cards by Yusan Wong — short, sourced explanations worth knowing, updated every morning.",
            f"{SITE}/learn/{cat}/",
        ) + header() + f"""
  <main id="main">
    <section class="learn-hero compact"><div class="wrap">
      <p class="label"><a href="/learn/">Learn</a> · Category</p>
      <h1>{label}</h1>
      <p class="lede">{len(cat_cards)} sourced cards. New {label.lower()} cards are added with the daily batch.</p>
      <p class="learn-stats"><a href="/learn/">← Back to the doomscroll</a></p>
    </div></section>
    <section class="wrap learn-list">
{chr(10).join(summary_html(c) for c in cat_cards)}
    </section>
  </main>
""" + footer()
        write(learn / cat / "index.html", html_doc)

    # --- Individual card pages ---
    by_id = {c["id"]: c for c in cards}
    for c in cards:
        related = [x for x in by_cat[c["category"]] if x["id"] != c["id"]][:3]
        prev_card = by_id.get(c["id"] - 1)
        next_card = by_id.get(c["id"] + 1)
        nav_links = []
        if prev_card:
            nav_links.append(f'<a href="{prev_card["url"]}">← Previous card</a>')
        if next_card:
            nav_links.append(f'<a href="{next_card["url"]}">Next card →</a>')
        json_ld = json.dumps({
            "@context": "https://schema.org", "@type": "Article",
            "headline": c["title"], "description": c["hook"],
            "author": {"@type": "Person", "name": "Yusan Wong", "url": f"{SITE}/"},
            "datePublished": c["createdAt"], "url": f"{SITE}{c['url']}",
            "articleSection": CATEGORIES[c["category"]],
            "isBasedOn": c["sourceUrl"],
        })
        html_doc = head(
            f"{c['title']} | Learn — Yusan Wong",
            c["hook"],
            f"{SITE}{c['url']}",
            og_type="article",
            extra=f'<script type="application/ld+json">{json_ld}</script>',
        ) + header() + f"""
  <main id="main">
    <section class="wrap learn-single">
      <p class="label learn-breadcrumb"><a href="/learn/">Learn</a> / <a href="/learn/{c['category']}/">{CATEGORIES[c['category']]}</a> / <a href="/learn/{c['date']}/">{pretty_date(local_date(c))}</a></p>
{card_html(c, heading="h1")}
      <nav class="learn-card-nav" aria-label="More cards">
        {' '.join(nav_links)}
        <a href="/learn/">Scroll today’s cards</a>
      </nav>
      <section class="learn-related">
        <p class="label">More {CATEGORIES[c['category']].lower()}</p>
{chr(10).join(summary_html(x) for x in related)}
      </section>
    </section>
  </main>
""" + footer()
        write(learn / "cards" / c["slug"] / "index.html", html_doc)

    # --- RSS ---
    items = []
    for c in cards[:50]:
        pub = format_datetime(parse_dt(c["createdAt"]).astimezone(timezone.utc))
        desc = f"{c['hook']} {c['takeaway']}"
        content = (f"<p>{esc(c['hook'])}</p><p>{esc(c['body'])}</p>"
                   f"<p><strong>Why it matters:</strong> {esc(c['whyItMatters'])}</p>"
                   f"<p><strong>Takeaway:</strong> {esc(c['takeaway'])}</p>"
                   f"<p>Source: <a href=\"{esc(c['sourceUrl'])}\">{esc(c['sourceName'])}</a></p>")
        items.append(f"""    <item>
      <title>{esc(c['title'])}</title>
      <link>{SITE}{c['url']}</link>
      <guid isPermaLink="true">{SITE}{c['url']}</guid>
      <pubDate>{pub}</pubDate>
      <category>{CATEGORIES[c['category']]}</category>
      <description>{esc(desc)}</description>
      <content:encoded><![CDATA[{content}]]></content:encoded>
    </item>""")
    rss = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Learn — Yusan Wong</title>
    <link>{SITE}/learn/</link>
    <atom:link href="{SITE}/learn/feed.xml" rel="self" type="application/rss+xml" />
    <description>Daily sourced knowledge cards on technology, medicine, healthcare and science.</description>
    <language>en</language>
    <lastBuildDate>{format_datetime(datetime.now(timezone.utc))}</lastBuildDate>
{chr(10).join(items)}
  </channel>
</rss>
"""
    write(learn / "feed.xml", rss)

    # --- Sitemap + robots ---
    urls = [(f"{SITE}/", updated), (f"{SITE}/reviews/", updated),
            (f"{SITE}/research-notebook/", updated), (f"{SITE}/learn/", updated)]
    urls += [(f"{SITE}/learn/{d}/", datetime.fromisoformat(d).date()) for d in dates]
    urls += [(f"{SITE}/learn/{cat}/", updated) for cat in CATEGORIES]
    urls += [(f"{SITE}{c['url']}", local_date(c)) for c in cards]
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url, lastmod in urls:
        sitemap.append(f"  <url><loc>{esc(url)}</loc><lastmod>{lastmod.isoformat()}</lastmod></url>")
    sitemap.append("</urlset>")
    write(root / "sitemap.xml", "\n".join(sitemap) + "\n")
    write(root / "robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n")

    print(f"generated {len(cards)} cards, {len(dates)} days, updated {updated}")


if __name__ == "__main__":
    main()
