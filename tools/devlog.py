"""The dev log: one post.md per post, built into the site and exported for itch.io and Steam.

  python3 tools/devlog.py media    shrink images (GIF -> animated WebP, big PNG/JPG -> WebP), drop duplicates
  python3 tools/devlog.py build    write devlog/<slug>/index.html, devlog/index.html, devlog/feed.xml,
                                   the latest posts on the home page, and per post itch.md + steam.txt

A post lives in devlog/<slug>/post.md, images beside it:

  ---
  title: The title
  date: 2026-12-12
  game: mantis              (museum, far-gate-rising, mantis, axi, vectrench, or studio)
  itch: https://...         (optional: where it is cross-posted)
  steam: https://...        (optional)
  gallery: a.webp, b.webp   (optional: images shown above the text)
  cover: a.webp             (optional: the picture on the lists; else the first gallery image, else the first in the text)
  ---

  Markdown (or HTML) body. Images: ![alt](a.webp)
  A trailer: [![Watch the trailer](trailer.jpg)](https://youtu.be/ID), on a line of its own. It plays in place on the
  site, and stays a linked picture in the feed and on itch.io.

To cross-post: `itch devlog new --file devlog/<slug>/itch.md` (from the game's folder), and paste
devlog/<slug>/steam.txt into a Steamworks event, uploading the images it names.
"""
import datetime as dt
import hashlib
import html
import os
import re
import sys
from email.utils import format_datetime

import markdown
from bs4 import BeautifulSoup
from PIL import Image, ImageSequence

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEVLOG = os.path.join(ROOT, "devlog")
SITE = "https://snabblesgames.com"

GAMES = {
    "museum": ("Sorry, the Museum is Closed", "https://cfreder2.github.io/sorry-the-museum-is-closed/"),
    "far-gate-rising": ("Far Gate Rising", "https://snabbles.itch.io/far-gate-rising"),
    "mantis": ("MANTIS", "https://snabbles.itch.io/mantis"),
    "axi": ("axi", "https://snabbles.itch.io/axi"),
    "vectrench": ("VECTRENCH", "https://snabbles.itch.io/vectrench"),
    "studio": ("Snabbles Games", SITE),
}
IMG_RE = re.compile(r"\.(png|jpe?g|gif|webp)$", re.I)


# ---- reading posts -----------------------------------------------------------------
def read_post(slug):
    path = os.path.join(DEVLOG, slug, "post.md")
    text = open(path).read()
    meta, body = {}, text
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        body = text[m.end():]
    body = body.strip()
    # a Markdown post may carry its title as the first "# " line, as itch's CLI expects
    if body.startswith("# ") and "title" not in meta:
        first, _, body = body.partition("\n")
        meta["title"] = first[2:].strip()
        body = body.strip()
    is_html = body.startswith("<")
    body_html = body if is_html else markdown.markdown(body, extensions=["extra", "sane_lists"])
    meta["slug"] = slug
    meta["gallery"] = [g.strip() for g in meta.get("gallery", "").split(",") if g.strip()]
    meta["body_html"] = body_html
    meta["body_src"] = body
    meta["is_html"] = is_html
    soup = BeautifulSoup(body_html, "html.parser")
    first_p = next((p.get_text(" ", strip=True) for p in soup.find_all("p") if p.get_text(strip=True)), "")
    meta["summary"] = first_p if len(first_p) <= 220 else first_p[:217].rsplit(" ", 1)[0] + "…"
    first_img = soup.find("img")
    meta["cover"] = meta.get("cover") or (meta["gallery"][0] if meta["gallery"] else (first_img["src"] if first_img else ""))
    stamp = meta.get("published", meta["date"]).replace(" UTC", "")
    try:
        meta["when"] = dt.datetime.fromisoformat(stamp).replace(tzinfo=dt.timezone.utc)
    except ValueError:
        meta["when"] = dt.datetime.fromisoformat(meta["date"]).replace(tzinfo=dt.timezone.utc)
    return meta


def all_posts():
    slugs = [d for d in os.listdir(DEVLOG) if os.path.isfile(os.path.join(DEVLOG, d, "post.md"))]
    return sorted((read_post(s) for s in slugs), key=lambda p: p["when"], reverse=True)


# ---- media -------------------------------------------------------------------------
def to_webp(src, dst, quality):
    im = Image.open(src)
    if getattr(im, "n_frames", 1) > 1:
        frames, durs = [], []
        for fr in ImageSequence.Iterator(im):
            frames.append(fr.convert("RGBA"))
            durs.append(fr.info.get("duration", 100))
        frames[0].save(dst, save_all=True, append_images=frames[1:], duration=durs, loop=0, quality=quality, method=4)
    else:
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
        if im.width > 1600:
            im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
        im.save(dst, quality=quality, method=6)


def media():
    for slug in sorted(os.listdir(DEVLOG)):
        folder = os.path.join(DEVLOG, slug)
        post = os.path.join(folder, "post.md")
        if not os.path.isfile(post):
            continue
        text = open(post).read()
        before = 0
        renames = {}
        seen = {}
        for f in sorted(os.listdir(folder)):
            if not IMG_RE.search(f):
                continue
            p = os.path.join(folder, f)
            before += os.path.getsize(p)
            digest = hashlib.sha1(open(p, "rb").read()).hexdigest()
            if digest in seen:                       # same picture twice: keep one
                renames[f] = seen[digest]
                os.remove(p)
                continue
            seen[digest] = f
            big = os.path.getsize(p) > 300_000
            if f.lower().endswith(".gif") or (big and not f.lower().endswith(".webp")):
                new = os.path.splitext(f)[0] + ".webp"
                to_webp(p, os.path.join(folder, new), 72 if f.lower().endswith(".gif") else 85)
                if os.path.getsize(os.path.join(folder, new)) < os.path.getsize(p):
                    os.remove(p)
                    renames[f] = new
                    seen[digest] = new
                else:
                    os.remove(os.path.join(folder, new))
        # a duplicate may point at a file that was then converted
        for k, v in list(renames.items()):
            while v in renames:
                v = renames[v]
            renames[k] = v
        for old, new in renames.items():
            text = text.replace(old, new)
        # a gallery picture that also sits in the body only needs showing once
        m = re.search(r"^gallery: (.*)$", text, re.M)
        if m:
            body = text.split("\n---\n", 1)[-1]
            keep = []
            for g in [g.strip() for g in m.group(1).split(",")]:
                if g not in keep and g not in body:
                    keep.append(g)
            text = text.replace(m.group(0), "gallery: " + ", ".join(keep) if keep else "")
            text = re.sub(r"\n\n+---", "\n---", text)
        open(post, "w").write(text)
        after = sum(os.path.getsize(os.path.join(folder, f)) for f in os.listdir(folder) if IMG_RE.search(f))
        print(f"{slug}: {before // 1024} KB -> {after // 1024} KB")


# ---- page pieces -------------------------------------------------------------------
def nice_date(d):
    return f"{d.day} {d.strftime('%B %Y')}"


HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{og_title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{og_image}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#100f18">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="Snabbles Games dev log" href="/devlog/feed.xml">
<link rel="stylesheet" href="/css/site.css">
</head>
<body>

<header class="top">
  <div class="wrap">
    <a class="logo" href="/" aria-label="Snabbles Games, home"><img class="px" src="/img/brand/snabbles-compact-2x.png" width="466" height="64" alt="Snabbles Games"></a>
    <nav><a href="/games/">Games</a><a href="/arcade/">Arcade</a><a class="wide" href="/devlog/">Dev log</a><a class="wide" href="/#contact">Contact</a></nav>
  </div>
</header>
"""

FOOT = """
<footer>
  <div class="wrap">
    <img class="px" src="/img/brand/snabbles-mark-small-32.png" width="32" height="32" alt="">
    <span>© 2026 Snabbles Games, LLC</span> · <a href="/">Home</a> · <a href="/devlog/feed.xml">RSS</a> · <a href="/press/">Press kit</a> · <a href="/privacy/">Privacy</a>
  </div>
</footer>

</body>
</html>
"""


def esc(s):
    return html.escape(s, quote=True)


def game_chip(p):
    name, _ = GAMES.get(p["game"], (p["game"], ""))
    return f'<a class="chip" href="/devlog/?game={esc(p["game"])}">{esc(name)}</a>'


GAME_COVERS = {"museum": "/img/gallery-ruins.jpg", "far-gate-rising": "/img/games/fargate.jpg",
               "mantis": "/img/games/mantis.gif", "axi": "/img/games/axi.jpg", "vectrench": "/img/games/vectrench.jpg"}


def cover_src(p, prefix):
    """The post's first image; with none, the game's cover art."""
    if p["cover"]:
        return f'{prefix}{p["slug"]}/{p["cover"]}'
    return GAME_COVERS.get(p["game"], "/img/brand/og-1200x630.png")


def card(p, prefix="/devlog/"):
    return f"""    <article class="post-card" data-game="{esc(p["game"])}">
      <a class="frame" href="{prefix}{p["slug"]}/"><img src="{cover_src(p, prefix)}" loading="lazy" alt=""></a>
      <div>
        <p class="post-meta">{game_chip(p)} <time datetime="{p["date"]}">{nice_date(dt.date.fromisoformat(p["date"]))}</time></p>
        <h3><a href="{prefix}{p["slug"]}/">{esc(p["title"])}</a></h3>
        <p class="blurb">{esc(p["summary"])}</p>
      </div>
    </article>"""


TRAILER_JS = """<script>
for (const b of document.querySelectorAll('.trailer')) b.addEventListener('click', () => {
  const f = document.createElement('iframe');
  f.src = 'https://www.youtube-nocookie.com/embed/' + b.dataset.yt + '?autoplay=1&rel=0';
  f.title = b.getAttribute('aria-label'); f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
  b.replaceWith(f);
});
</script>"""


def trailers(body):
    """A picture linked to YouTube becomes a player that loads nothing from YouTube until it's clicked."""
    return re.sub(r'<p><a href="https://youtu\.be/([\w-]+)"><img alt="([^"]*)" src="([^"]+)" ?/?></a></p>',
                  r'<button class="trailer frame" type="button" data-yt="\1" aria-label="\2">'
                  r'<img src="\3" alt=""><span class="play-icon" aria-hidden="true">▶</span></button>', body)


def post_page(p, newer, older):
    name, game_url = GAMES.get(p["game"], (p["game"], ""))
    gallery = ""
    if p["gallery"]:
        imgs = "".join(f'<a href="{g}"><img src="{g}" loading="lazy" alt=""></a>' for g in p["gallery"])
        gallery = f'<div class="post-gallery">{imgs}</div>'
    also = []
    if p.get("itch"):
        also.append(f'<a href="{esc(p["itch"])}">itch.io</a>')
    if p.get("steam"):
        also.append(f'<a href="{esc(p["steam"])}">Steam</a>')
    also_html = f' · Also on {" and ".join(also)}' if also else ""
    nav = []
    if older:
        nav.append(f'<a class="older" href="/devlog/{older["slug"]}/">◂ {esc(older["title"])}</a>')
    if newer:
        nav.append(f'<a class="newer" href="/devlog/{newer["slug"]}/">{esc(newer["title"])} ▸</a>')
    og = f'{SITE}/devlog/{p["slug"]}/{p["cover"]}' if p["cover"] and not p["cover"].endswith(".webp") else f"{SITE}/img/brand/og-1200x630.png"
    head = HEAD.format(title=esc(f'{p["title"]} · Snabbles Games dev log'), desc=esc(p["summary"]),
                       og_title=esc(p["title"]), og_image=og, url=f'{SITE}/devlog/{p["slug"]}/')
    play = f'<p class="post-play"><a class="btn" href="{esc(game_url)}">Play {esc(name)}</a></p>' if p["game"] != "studio" else ""
    body = trailers(p["body_html"])
    return head + f"""
<main class="wrap post">
  <p class="kicker"><a href="/devlog/">Dev log</a></p>
  <h1>{esc(p["title"])}</h1>
  <p class="post-meta">{game_chip(p)} <time datetime="{p["date"]}">{nice_date(dt.date.fromisoformat(p["date"]))}</time>{also_html}</p>
  {gallery}
  <div class="prose">
{body}
  </div>
  {play}
  <nav class="post-nav">{"".join(nav)}</nav>
</main>
""" + (TRAILER_JS if body != p["body_html"] else "") + FOOT


def index_page(posts):
    games_present = [g for g in GAMES if any(p["game"] == g for p in posts)]
    chips = '<button type="button" data-game="" aria-pressed="true">All</button>' + "".join(
        f'<button type="button" data-game="{g}" aria-pressed="false">{esc(GAMES[g][0])}</button>' for g in games_present)
    head = HEAD.format(title="Dev log · Snabbles Games", desc="Notes from making Snabbles Games' games.",
                       og_title="Snabbles Games dev log", og_image=f"{SITE}/img/brand/og-1200x630.png", url=f"{SITE}/devlog/")
    cards = "\n".join(card(p) for p in posts)
    return head + f"""
<main class="wrap devlog-index">
  <h1 class="kicker">Dev log</h1>
  <p class="lede">Notes from making the games: what changed, what broke, and what the numbers said. <a href="/devlog/feed.xml">RSS</a></p>
  <div class="filters" role="group" aria-label="Show posts about">{chips}</div>
  <div class="post-list">
{cards}
  </div>
</main>
<script>
(() => {{
  const btns = document.querySelectorAll(".filters button");
  const cards = document.querySelectorAll(".post-card");
  function show(game) {{
    btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.game === game)));
    cards.forEach((c) => (c.hidden = game && c.dataset.game !== game));
  }}
  btns.forEach((b) => b.addEventListener("click", () => {{
    show(b.dataset.game);
    history.replaceState(null, "", b.dataset.game ? "?game=" + b.dataset.game : location.pathname);
  }}));
  show(new URLSearchParams(location.search).get("game") || "");
}})();
</script>
""" + FOOT


def feed(posts):
    items = []
    for p in posts[:30]:
        url = f'{SITE}/devlog/{p["slug"]}/'
        body = re.sub(r'(src|href)="(?!https?:|/|#|mailto:)([^"]+)"', lambda m: f'{m.group(1)}="{url}{m.group(2)}"', p["body_html"])
        items.append(f"""  <item>
    <title>{esc(p["title"])}</title>
    <link>{url}</link>
    <guid>{url}</guid>
    <pubDate>{format_datetime(p["when"])}</pubDate>
    <category>{esc(GAMES.get(p["game"], (p["game"],))[0])}</category>
    <description>{esc(body)}</description>
  </item>""")
    return f"""<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>Snabbles Games dev log</title>
  <link>{SITE}/devlog/</link>
  <atom:link href="{SITE}/devlog/feed.xml" rel="self" type="application/rss+xml"/>
  <description>Notes from making Snabbles Games' games.</description>
  <language>en</language>
{chr(10).join(items)}
</channel>
</rss>
"""


# ---- exports for itch.io and Steam ---------------------------------------------------
def itch_md(p):
    """Markdown for `itch devlog new --file`: first line is the title, images sit beside the file."""
    if p["is_html"]:
        body = p["body_src"]
    else:
        body = p["body_src"]
    gallery = "\n".join(f"![]({g})" for g in p["gallery"])
    link = f'{SITE}/devlog/{p["slug"]}/'
    return f'# {p["title"]}\n\n{gallery + chr(10) + chr(10) if gallery else ""}{body}\n\n*Also on the Snabbles Games dev log: [{link}]({link})*\n'


def steam_bbcode(p):
    """Steam event text. Steam has no posting API: paste this in, upload the images it names."""
    soup = BeautifulSoup(p["body_html"], "html.parser")

    def walk(node):
        out = ""
        for c in node.children:
            if isinstance(c, str):
                out += re.sub(r"\s+", " ", c)
                continue
            inner = walk(c)
            t = c.name
            if t in ("h1", "h2"):
                out += f"\n[h2]{inner.strip()}[/h2]\n"
            elif t in ("h3", "h4"):
                out += f"\n[h3]{inner.strip()}[/h3]\n"
            elif t == "p":
                out += f"\n{inner.strip()}\n"
            elif t in ("strong", "b"):
                out += f"[b]{inner}[/b]"
            elif t in ("em", "i"):
                out += f"[i]{inner}[/i]"
            elif t == "a":
                out += f'[url={c.get("href", "")}]{inner}[/url]'
            elif t == "ul":
                out += f"\n[list]{inner}\n[/list]\n"
            elif t == "ol":
                out += f"\n[olist]{inner}\n[/olist]\n"
            elif t == "li":
                out += f"\n[*]{inner.strip()}"
            elif t == "blockquote":
                out += f"\n[quote]{inner.strip()}[/quote]\n"
            elif t in ("code", "pre"):
                out += f"[code]{inner}[/code]"
            elif t == "hr":
                out += "\n[hr][/hr]\n"
            elif t == "img":
                out += f'\n[img]UPLOAD THIS IMAGE: {c.get("src", "")}[/img]\n'
            elif t == "br":
                out += "\n"
            else:
                out += inner
        return out

    gallery = "".join(f"[img]UPLOAD THIS IMAGE: {g}[/img]\n" for g in p["gallery"])
    text = walk(soup)
    text = re.sub(r"\n{3,}", "\n\n", gallery + text).strip()
    link = f'{SITE}/devlog/{p["slug"]}/'
    return f'TITLE: {p["title"]}\n\n{text}\n\n[i]Also on the Snabbles Games dev log: [url={link}]{link}[/url][/i]\n'


# ---- home page block -------------------------------------------------------------------
def home_block(posts):
    cards = "\n".join(card(p) for p in posts[:3])
    return f"""<!-- devlog:latest (written by tools/devlog.py build) -->
<section id="devlog">
  <div class="wrap">
    <h2 class="kicker">Dev log</h2>
    <div class="post-list compact">
{cards}
    </div>
    <p class="more"><a class="play" href="/devlog/">All posts ▸</a></p>
  </div>
</section>
<!-- /devlog:latest -->"""


def build():
    posts = all_posts()
    for i, p in enumerate(posts):
        newer = posts[i - 1] if i > 0 else None
        older = posts[i + 1] if i + 1 < len(posts) else None
        folder = os.path.join(DEVLOG, p["slug"])
        open(os.path.join(folder, "index.html"), "w").write(post_page(p, newer, older))
        open(os.path.join(folder, "itch.md"), "w").write(itch_md(p))
        open(os.path.join(folder, "steam.txt"), "w").write(steam_bbcode(p))
    open(os.path.join(DEVLOG, "index.html"), "w").write(index_page(posts))
    open(os.path.join(DEVLOG, "feed.xml"), "w").write(feed(posts))
    home = os.path.join(ROOT, "index.html")
    s = open(home).read()
    block = home_block(posts)
    if "<!-- devlog:latest" in s:
        s = re.sub(r"<!-- devlog:latest.*?<!-- /devlog:latest -->", lambda m: block, s, flags=re.S)
    else:
        s = s.replace('<section class="band">', block + "\n\n" + '<section class="band">', 1)
    open(home, "w").write(s)
    print(f"built {len(posts)} posts")


if __name__ == "__main__":
    {"media": media, "build": build}[sys.argv[1] if len(sys.argv) > 1 else "build"]()
