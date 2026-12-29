"""Game pages, built from each game's itch.io page.

  python3 tools/games.py fetch    read each game's itch.io page and save games/<slug>/itch.json, its screenshots and
                                  the pictures in its description (shrunk to WebP) beside it
  python3 tools/games.py build    write games/<slug>/index.html and games/index.html, and point the home page's
                                  game cards at them

Run fetch again after changing a game's page on itch.io, then build. A game whose itch page is still a draft
(draft=True) gets its text, tags and AI disclosure through the `itch` CLI (signed in as the owner), its screenshots
from the `shots` listed below, and no itch.io link until the page is public. A game coming soon (soon=True) has no
itch.io page yet: fetch leaves it alone, its games/<slug>/itch.json is written by hand, and its pages show "Coming soon"
where the others have a Play button.
"""
import datetime as dt
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import urllib.request

from bs4 import BeautifulSoup
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import devlog  # noqa: E402  (shared page chrome, image shrinking, dev log posts)

ROOT = devlog.ROOT
OUT = os.path.join(ROOT, "games")
SITE = devlog.SITE
ITCH = "https://snabbles.itch.io/"
UA = "Mozilla/5.0 (snabblesgames.com page builder)"
KIT = os.path.expanduser("~/Desktop/Sorry-the-Museum-is-Closed-itch/v12/shots")

GAMES = [
    dict(slug="sorry-the-museum-is-closed", itch="sorry-the-museum-is-closed", devlog="museum",
         title="Sorry, the Museum is Closed", kicker="Open beta, out now", status="Open beta",
         fix=[("Below the game there are also versions", "Below the game on its itch.io page there are also versions")],
         tagline="Drive a toy RC car through a great art museum after hours, and find out why it's really closed.", card_tags=["Exploration", "3D"], video="zq2tipC0yZo",
         cover="/img/gallery-ruins.jpg", platforms="Plays on: Web browser, Windows, macOS, Linux (open beta)"),
    # No itch.io page yet (manual: its itch.json is written by hand). Its own copy is the arcade's arcade/avara-next/,
    # built by its repository, so Play goes straight into the game.
    dict(slug="avara-next", itch=None, devlog="avara-next", manual=True, cover="/img/games/avara-next.jpg",
         kicker="Open beta, out now", play="/arcade/avara-next/", play_label="Play the open beta", card_label="Play the open beta",
         beta="""<h2>Open beta</h2>
<p>Avara Next is in open beta: play it free in your browser now, with friends from a shared link or against bots. """
              """It's a beta, so things may still change or break. If something does, or a level plays badly, tell me at """
              """<a href="mailto:dev@snabblesgames.com?subject=Avara%20Next%20beta">dev@snabblesgames.com</a>.</p>
<h2>Build your own levels</h2>
<p>Levels are built by talking to an AI agent. Connect Claude, or any agent that can add a remote MCP server, to the """
              """Avara Next level tools, sign in with Google, and describe the arena you want. The agent builds it, bots """
              """playtest it, and you can share it with friends or publish it to Community Levels for everyone. The """
              """<a href="https://cfreder2.github.io/avara-next/web/levels.html">Levels page</a> has the address and how to """
              """connect. During the beta, a person looks at each builder's first three published levels before they go live.</p>
""",
         card_tags=["Multiplayer", "Arena shooter", "Open beta"], platforms="Plays on: Web browser (open beta)"),
    dict(slug="far-gate-rising", itch="far-gate-rising", devlog="far-gate-rising", cover="/img/games/fargate.jpg",
         card_tags=["Idle", "Space trading"], platforms="Plays on: Web browser"),
    # itch.io has the first five levels; the full game is an open beta here, so its page and player say so (`beta`)
    dict(slug="mantis", itch="mantis", devlog="mantis", cover="/img/games/mantis.gif",
         kicker="Open beta, out now", status="Open beta", play_label="Play the open beta", itch_label="First five levels on itch.io",
         fix=[("MANTIS is a short and free side-view", "MANTIS is a side-view"),
              ("There are 5 levels: a moonlit meadow", "The first five levels are a moonlit meadow"),
              ("<h2>Four worlds to play</h2>", "<h2>Four of the first worlds</h2>")],
         beta="""<h2>The full game is in open beta</h2>
<p>All twenty levels are here to play, free while the beta lasts. After the first five come fifteen more, among them """
              """a temple, a glacier, the Nile, a bell tower, a storm, a night city, the deep and a factory.</p>
<p>It's a beta, so things may still change or break. If something does, or a level is too hard, too easy or too dull, """
              """tell me at <a href="mailto:dev@snabblesgames.com?subject=MANTIS%20beta">dev@snabblesgames.com</a>. """
              """The code in the bottom corner of the game says which version you played.</p>""",
         beta_note="Open beta: all twenty levels, free while the beta lasts.",
         beta_shots=[f"/img/games/mantis-beta/{n}.webp" for n in ("glacier", "nile", "workshop", "nightcity", "storm", "deep")],
         card_tags=["Physics platformer", "Open beta"], platforms="Plays on: Web browser (open beta)"),
    dict(slug="axi", itch="axi", devlog="axi", cover="/img/games/axi.jpg",
         card_tags=["Platformer"], platforms="Plays on: Web browser"),
    dict(slug="vectrench", itch="vectrench", devlog="vectrench", cover="/img/games/vectrench.jpg",
         card_tags=["Rail shooter"], platforms="Plays on: Web browser"),
]
for g in GAMES:
    g.setdefault("draft", False)
    g.setdefault("soon", False)
    g.setdefault("play", None if g["soon"] else f"/arcade/{g['slug']}/")  # played here, in the arcade (tools/arcade.py)
    g.setdefault("play_label", "Play free")
    g.setdefault("manual", False)
    g["itch_url"] = None if g["draft"] or g["soon"] or not g["itch"] else ITCH + g["itch"]

PLATFORM = {"HTML5": "Web browser", "Windows": "Windows", "macOS": "macOS", "Linux": "Linux", "Android": "Android", "iOS": "iOS"}
INFO = ["Status", "Platforms", "Published", "Updated", "Genre", "Tags", "Inputs", "Languages", "Average session", "AI Disclosure"]
KEEP = {"p", "br", "h1", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "a", "ul", "ol", "li", "img", "blockquote",
        "table", "thead", "tbody", "tr", "td", "th", "hr", "code", "pre"}


# ---- fetching ------------------------------------------------------------------------
def get(url):
    req = urllib.request.Request(url if not url.startswith("//") else "https:" + url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def save_picture(data_or_path, folder, name, max_w=1600):
    """Save as WebP (animated GIFs stay animated); returns the file name."""
    tmp = os.path.join(folder, ".tmp")
    if isinstance(data_or_path, bytes):
        open(tmp, "wb").write(data_or_path)
        src = tmp
    else:
        src = data_or_path
    out = name + ".webp"
    im = Image.open(src)
    if getattr(im, "n_frames", 1) > 1:  # animated: smaller, or one GIF weighs more than the page
        from PIL import ImageSequence
        w = min(640, im.width); h = round(im.height * w / im.width)
        frames, durs = [], []
        for fr in ImageSequence.Iterator(im):
            frames.append(fr.convert("RGBA").resize((w, h), Image.LANCZOS))
            durs.append(fr.info.get("duration", 100))
        frames[0].save(os.path.join(folder, out), save_all=True, append_images=frames[1:], duration=durs, loop=0, quality=55, method=4)
    else:
        devlog.to_webp(src, os.path.join(folder, out), 80)
    if os.path.exists(tmp):
        os.remove(tmp)
    return out


def youtube_id(s):
    m = re.search(r"youtube(?:-nocookie)?\.com/embed/([\w-]{6,})", s or "")
    return m.group(1) if m else None


def clean_description(frag, folder):
    """itch's description HTML, cut down to plain elements, with its pictures saved beside the page."""
    soup = BeautifulSoup(frag, "html.parser")
    video = None
    for b in soup.select(".embed_preload"):
        video = video or youtube_id(b.get("data-embed_code"))
        b.decompose()
    for f in soup.find_all("iframe"):
        video = video or youtube_id(f.get("src"))
        f.decompose()
    for img in soup.find_all("img"):
        src = img.get("src") or ""
        if not src:
            img.decompose()
            continue
        name = "d-" + hashlib.sha1(src.encode()).hexdigest()[:10]
        try:
            img["src"] = save_picture(get(src), folder, name)
        except Exception as e:  # a picture that won't load is left out, not fatal
            print("  skipped picture", src, e)
            img.decompose()
            continue
        img["loading"] = "lazy"
    for el in list(soup.find_all(True)):
        if el.name not in KEEP:
            el.unwrap()
            continue
        keep = {"a": ("href",), "img": ("src", "alt", "loading"), "td": ("colspan", "rowspan"), "th": ("colspan", "rowspan")}.get(el.name, ())
        el.attrs = {k: v for k, v in el.attrs.items() if k in keep}
    for p in soup.find_all("p"):
        if not p.get_text(strip=True) and not p.find("img"):
            p.decompose()
    return str(soup).strip(), video


def when(abbr):
    """'12 December 2026 @ 13:27 UTC' -> '2026-12-12'"""
    m = re.match(r"(\d+) (\w+) (\d{4})", abbr or "")
    return dt.datetime.strptime(" ".join(m.groups()), "%d %B %Y").date().isoformat() if m else None


def fetch_public(g, folder):
    page = BeautifulSoup(get(ITCH + g["itch"]), "html.parser")
    title = page.select_one("h1.game_title").get_text(strip=True)
    tagline = (page.select_one('meta[name="description"]') or {}).get("content", "")
    desc, video = clean_description(str(page.select_one(".formatted_description")), folder)
    for old, new in g.get("fix", []):  # words that only make sense on itch.io
        desc = desc.replace(old, new)
    v = page.select_one(".video_embed iframe")
    video = youtube_id(v.get("src")) if v else video
    info = []
    for tr in page.select(".game_info_panel_widget tr"):
        td = tr.find_all("td")
        label = td[0].get_text(" ", strip=True)
        if label not in INFO:
            continue
        if label in ("Published", "Updated"):
            a = td[1].find("abbr")
            value = when(a.get("title")) if a else None
        elif label == "Platforms":
            value = ", ".join(PLATFORM.get(a.get_text(strip=True), a.get_text(strip=True)) for a in td[1].find_all("a"))
        elif label == "AI Disclosure":
            value = td[1].get_text(" ", strip=True).replace(" ,", ",")
        else:
            value = ", ".join(a.get_text(strip=True) for a in td[1].find_all("a")) or td[1].get_text(" ", strip=True)
        if value:
            info.append([label, value])
    shots = []
    for i, a in enumerate(page.select(".screenshot_list a"), 1):
        shots.append(save_picture(get(a["href"]), folder, f"shot-{i:02d}"))
    if g.get("status"):  # itch.io offers no "Open beta" status
        info = [[k, g["status"] if k == "Status" else v] for k, v in info]
    return dict(title=g.get("title") or title, tagline=g.get("tagline") or tagline, description=desc, video=video, info=info, shots=shots)


def itch_cli(*args):
    return subprocess.run(["itch", *args], capture_output=True, text=True, check=True).stdout


def fetch_draft(g, folder):
    desc_html = itch_cli("page", g["itch"], "--show-current")
    desc, video = clean_description(desc_html, folder)
    # the itch page's Downloads section speaks of the files below the game on itch.io; this page has none to offer
    # until the itch page is public, so it is left out here
    soup = BeautifulSoup(desc, "html.parser")
    for h in soup.find_all("h2"):
        if h.get_text(strip=True) == "Downloads":
            n = h.next_sibling
            while n is not None and getattr(n, "name", None) != "h2":
                nxt = n.next_sibling; n.extract(); n = nxt
            h.decompose()
    desc = str(soup)
    tags = itch_cli("tags", g["itch"]).split(":", 1)[1].strip()
    ai = itch_cli("ai", g["itch"]).splitlines()
    kinds = ai[0].split("·", 1)[1].strip() if "·" in ai[0] else ""
    statement = next((l.split("statement:", 1)[1].strip() for l in ai if "statement:" in l), "")
    info = [["Status", "Open beta"], ["Platforms", "Web browser"], ["Tags", tags],
            ["AI Disclosure", "AI Assisted, " + ", ".join(k.capitalize() for k in kinds.split(", ")) + (" " + statement if statement else "")]]
    shots = [save_picture(p, folder, f"shot-{i:02d}") for i, p in enumerate(g["shots"], 1)]
    tagline = BeautifulSoup(desc, "html.parser").get_text(" ", strip=True).split(". ")[0] + "."
    return dict(title="Sorry, the Museum is Closed", tagline=tagline, description=desc, video=g.get("video") or video,
                info=info, shots=shots)


def fetch():
    for g in GAMES:
        if g["soon"] or g["manual"]:  # no itch.io page yet: its itch.json is written by hand
            continue
        folder = os.path.join(OUT, g["slug"])
        os.makedirs(folder, exist_ok=True)
        for f in os.listdir(folder):  # pictures from an older fetch
            if f.endswith((".webp", ".jpg")):
                os.remove(os.path.join(folder, f))
        d = fetch_draft(g, folder) if g["draft"] else fetch_public(g, folder)
        if d["video"]:  # the trailer's poster, so the page loads nothing from YouTube until it's played
            for size in ("maxresdefault", "hqdefault"):
                try:
                    data = get(f"https://i.ytimg.com/vi/{d['video']}/{size}.jpg")
                    if len(data) > 2000:
                        open(os.path.join(folder, "trailer.jpg"), "wb").write(data)
                        break
                except Exception:
                    pass
        if d["shots"]:  # a JPEG for link previews (og:image)
            im = Image.open(os.path.join(folder, d["shots"][0])).convert("RGB")
            im.thumbnail((1200, 1200))
            im.save(os.path.join(folder, "og.jpg"), quality=85)
        d["fetched"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="minutes")
        json.dump(d, open(os.path.join(folder, "itch.json"), "w"), indent=1, ensure_ascii=False)
        print(f"{g['slug']}: {len(d['shots'])} screenshots, {len(d['description'])} characters of description, trailer {d['video'] or 'none'}")


# ---- building ------------------------------------------------------------------------
esc = devlog.esc

def nice(iso):
    d = dt.date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%B %Y')}"


def info_html(info):
    rows = []
    for label, value in info:
        shown = {"AI Disclosure": "AI disclosure", "Average session": "Average session"}.get(label, label)
        if label in ("Published", "Updated"):
            value_html = f'<time datetime="{value}">{nice(value)}</time>'
        elif label == "AI Disclosure":  # the boxes ticked on itch, then the developer's own statement
            m = re.match(r"AI Assisted((?:, [A-Z][a-z]+)*)\s*(.*)$", value, re.S)
            kinds = m.group(1).lstrip(", ") if m else value
            value_html = esc(kinds) + (f'<span class="statement">{esc(m.group(2))}</span>' if m and m.group(2) else "")
        else:
            value_html = esc(value)
        rows.append(f"      <dt>{esc(shown)}</dt><dd>{value_html}</dd>")
    return "\n".join(rows)


def game_page(g, d, posts):
    base = f"/games/{g['slug']}/"
    hero = (f'<button class="trailer frame" type="button" data-yt="{esc(d["video"])}" aria-label="Play the {esc(d["title"])} trailer">'
            f'<img src="trailer.jpg" alt=""><span class="play-icon" aria-hidden="true">▶</span></button>') if d["video"] else \
           (f'<span class="frame"><img src="{esc(d["shots"][0])}" alt=""></span>' if d["shots"] else "")
    rest = d["shots"] if d["video"] else d["shots"][1:]  # with no trailer, the first screenshot is already at the top
    shots = "".join(f'<a href="{esc(s)}"><img src="{esc(s)}" loading="lazy" alt="Screenshot of {esc(d["title"])}"></a>' for s in rest)
    tags = next((v for k, v in d["info"] if k == "Tags"), "")
    buttons = ('<span class="btn ghost">Coming soon</span>' if g["soon"]
               else f'<a class="btn" href="{esc(g["play"])}">{esc(g["play_label"])}</a>')
    if g["itch_url"] and g["itch_url"] != g["play"]:
        buttons += f' <a class="btn ghost" href="{esc(g["itch_url"])}">{esc(g.get("itch_label", "On itch.io"))}</a>'
    own = [p for p in posts if p["game"] == g["devlog"]]
    log = ""
    if own:
        cards = "\n".join(devlog.card(p) for p in own[:6])
        more = f'<p class="more"><a class="play" href="/devlog/?game={esc(g["devlog"])}">All {esc(d["title"])} posts ▸</a></p>' if len(own) > 6 else ""
        log = f"""
  <section class="game-log">
    <h2 class="kicker">Dev log</h2>
    <div class="post-list compact">
{cards}
    </div>
    {more}
  </section>"""
    source = (f'From the game\'s <a href="{esc(g["itch_url"])}">itch.io page</a>.' if g["itch_url"]
              else "" if g["soon"] or g["manual"] else "From the game's itch.io page, which opens with the full release.")
    head = devlog.HEAD.format(title=esc(f'{d["title"]} · Snabbles Games'), desc=esc(d["tagline"]), og_title=esc(d["title"]),
                              og_image=f"{SITE}{base}og.jpg", url=f"{SITE}{base}")
    if g.get("beta_shots"):  # pictures of what only the beta has, kept in img/games/ (fetch clears this folder)
        shots = "".join(f'<a href="{esc(s)}"><img src="{esc(s)}" loading="lazy" alt="Screenshot of the {esc(d["title"])} open beta"></a>'
                        for s in g["beta_shots"]) + shots
    return head + f"""
<main class="wrap game">
  <p class="kicker"><a href="/games/">Games</a>{' · ' + esc(g["kicker"]) if g.get("kicker") else ''}</p>
  <div class="game-top">
    {hero}
    <div class="game-intro">
      <h1>{esc(d["title"])}</h1>
      <p class="lead">{esc(d["tagline"])}</p>
      <ul class="tags">{"".join(f"<li>{esc(t)}</li>" for t in g["card_tags"])}</ul>
      <p class="platforms">{esc(g["platforms"])}</p>
      <p class="game-actions">{buttons}</p>
    </div>
  </div>
  {f'<div class="post-gallery shots">{shots}</div>' if shots else ''}
  <div class="game-body">
    <div class="prose">
{g.get("beta", "")}{d["description"]}
    </div>
    <aside class="game-info" aria-label="Details">
      <h2 class="kicker">Details</h2>
      <dl>
{info_html(d["info"])}
      </dl>
      {f'<p class="source">{source}</p>' if source else ''}
    </aside>
  </div>{log}
</main>
{devlog.TRAILER_JS if d["video"] else ""}""" + devlog.FOOT


def card(g, d, kicker=False):
    href = f"/games/{g['slug']}/"
    return f"""    <article class="card">
      <a class="frame" href="{href}"><img src="{esc(g["cover"])}" width="630" height="500" loading="lazy" alt="{esc(d["title"])}"></a>
      <h3><a href="{href}">{esc(d["title"])}</a></h3>
      <ul class="tags">{"".join(f"<li>{esc(t)}</li>" for t in g["card_tags"])}</ul>
      <p class="blurb">{esc(d["tagline"])}</p>
      <p class="platforms">{esc(g["platforms"])}</p>
      {'<span class="play">Coming soon</span>' if g["soon"] else f'<a class="play" href="{esc(g["play"])}">{g.get("card_label") or ("Play the free beta" if g["draft"] else "Play free")} ▸</a>'}
    </article>"""


def index_page(pairs):
    head = devlog.HEAD.format(title="Games · Snabbles Games", desc="Every Snabbles Games game. All of them play free in your web browser.",
                              og_title="Games", og_image=f"{SITE}/img/brand/og-1200x630.png", url=f"{SITE}/games/")
    cards = "\n".join(card(g, d) for g, d in pairs)
    return head + f"""
<main class="wrap devlog-index">
  <h1 class="kicker">Games</h1>
  <p class="lede">All of them play free in your web browser.</p>
  <div class="games">
{cards}
  </div>
</main>
""" + devlog.FOOT


def link_home(pairs):
    """Point the home page's game pictures and titles at the game pages; the Play links still go to the game."""
    home = os.path.join(ROOT, "index.html")
    s = open(home).read()
    for g, d in pairs:
        page = f"/games/{g['slug']}/"
        if g["soon"] or g["manual"]:  # its home card is written by hand and already points here
            continue
        if g["draft"]:
            s = s.replace(f'<a class="frame" href="{g["play"]}">', f'<a class="frame" href="{page}">')
            s = s.replace("<h3>Sorry, the Museum is Closed</h3>", f'<h3><a href="{page}">Sorry, the Museum is Closed</a></h3>')
        else:
            s = s.replace(f'<a class="frame" href="{g["itch_url"]}">', f'<a class="frame" href="{page}">')
            s = s.replace(f'<h3><a href="{g["itch_url"]}">', f'<h3><a href="{page}">')
    open(home, "w").write(s)


def build():
    posts = devlog.all_posts()
    pairs = []
    for g in GAMES:
        folder = os.path.join(OUT, g["slug"])
        d = json.load(open(os.path.join(folder, "itch.json")))
        open(os.path.join(folder, "index.html"), "w").write(game_page(g, d, posts))
        pairs.append((g, d))
    open(os.path.join(OUT, "index.html"), "w").write(index_page(pairs))
    link_home(pairs)
    print(f"built {len(pairs)} game pages")


if __name__ == "__main__":
    {"fetch": fetch, "build": build}[sys.argv[1] if len(sys.argv) > 1 else "build"]()
