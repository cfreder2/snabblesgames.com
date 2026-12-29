"""The Snabbles Games Arcade: every game, played here on snabblesgames.com.

  python3 tools/arcade.py fetch [slug ...]   download each hosted game's itch.io HTML5 build (butler fetch
                                             snabbles/<itch>:html) into arcade/<slug>/play/
  python3 tools/arcade.py build              write arcade/index.html and each game's arcade/<slug>/index.html

Run fetch after pushing a new build to itch.io with butler, then build, then commit. The games and their text
come from tools/games.py (GAMES and games/<slug>/itch.json): build games.py first when a game is new.

A game is played here one of four ways (`how` below):
  - "hosted": its itch.io build is copied into arcade/<slug>/play/ and served from this site;
  - "beta": the same, but the copy comes from the game's own repository and not from itch.io, which has less of it:
    MANTIS has its first five levels there and all twenty here (README.md says how to update it). fetch leaves it be;
  - "frame": a copy of our own served elsewhere, in a frame (`src`), for a build too big to keep in this repository:
    Sorry, the Museum is Closed is 274 MB, and every new build would add as much to the history. Its copy on GitHub
    Pages (its own repository's deploy) is always the newest. Not itch.io's player: that loads Google Analytics,
    and this site promises no third-party tracking;
  - "own": a game that keeps its own copy under arcade/<slug>/ and is built elsewhere (Avara Next: its repository's
    tools/build-site.mjs --host snabbles). Its card goes straight into the game, which is a whole page of its own;
    build never writes arcade/<slug>/index.html for it (that file is the game's).
"""
import json
import os
import shutil
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import devlog  # noqa: E402
import games  # noqa: E402

ROOT = devlog.ROOT
OUT = os.path.join(ROOT, "arcade")
SITE = devlog.SITE
esc = devlog.esc

# How each game plays here. `aspect` is the frame's width over height (each game scales to its frame).
ARCADE = {
    "sorry-the-museum-is-closed": dict(how="frame", src="https://cfreder2.github.io/sorry-the-museum-is-closed/", aspect="16 / 9"),
    "avara-next": dict(how="own", aspect="16 / 9"),
    "far-gate-rising": dict(how="hosted", aspect="16 / 9"),
    "mantis": dict(how="beta", aspect="16 / 9"),
    "axi": dict(how="hosted", aspect="16 / 9"),
    "vectrench": dict(how="hosted", aspect="16 / 9"),
}


def entries():
    """(game, its itch.json, its arcade settings), in games.py's order."""
    out = []
    for g in games.GAMES:
        a = ARCADE.get(g["slug"])
        if a is None:
            continue
        d = json.load(open(os.path.join(ROOT, "games", g["slug"], "itch.json")))
        out.append((g, d, a))
    return out


def playable(g, a):
    return not g.get("soon") and a["how"] in ("hosted", "beta", "frame", "own")


# ---- fetching ------------------------------------------------------------------------
def fetch(only=()):
    for g, d, a in entries():
        if a["how"] != "hosted" or (only and g["slug"] not in only):
            continue
        dest = os.path.join(OUT, g["slug"], "play")
        tmp = dest + ".new"
        shutil.rmtree(tmp, ignore_errors=True)
        subprocess.run(["butler", "fetch", f"snabbles/{g['itch']}:html", tmp], check=True)
        if not os.path.exists(os.path.join(tmp, "index.html")):
            sys.exit(f"{g['slug']}: the build has no index.html at its top")
        shutil.rmtree(dest, ignore_errors=True)
        os.rename(tmp, dest)
        n = sum(len(f) for _, _, f in os.walk(dest))
        print(f"{g['slug']}: {n} files in arcade/{g['slug']}/play/")


# ---- building ------------------------------------------------------------------------
def head(title, desc, url, og_image):
    h = devlog.HEAD.format(title=esc(title), desc=esc(desc), og_title=esc(title), og_image=og_image, url=url)
    return h.replace('<link rel="stylesheet" href="/css/site.css">',
                     '<link rel="stylesheet" href="/css/site.css">\n<link rel="stylesheet" href="/css/arcade.css">')


def card(g, d, a):
    page = f"/arcade/{g['slug']}/"
    tags = "".join(f"<li>{esc(t)}</li>" for t in g["card_tags"])
    if playable(g, a):
        label = "Play the open beta" if a["how"] in ("beta", "own") else "Play"
        frame = f'<a class="frame" href="{page}"><img src="{esc(g["cover"])}" width="630" height="500" loading="lazy" alt="{esc(d["title"])}"></a>'
        title = f'<h3><a href="{page}">{esc(d["title"])}</a></h3>'
        play = f'<a class="play" href="{page}">{label} ▸</a>'
    else:
        about = f"/games/{g['slug']}/"
        frame = f'<a class="frame" href="{about}"><img src="{esc(g["cover"])}" width="630" height="500" loading="lazy" alt="{esc(d["title"])}"></a>'
        title = f'<h3><a href="{about}">{esc(d["title"])}</a></h3>'
        play = '<span class="play">Coming soon</span>'
    return f"""    <article class="card">
      {frame}
      {title}
      <ul class="tags">{tags}</ul>
      <p class="blurb">{esc(d["tagline"])}</p>
      {play}
    </article>"""


def index_page(es):
    cards = "\n".join(card(g, d, a) for g, d, a in es)
    return head("Arcade · Snabbles Games", "Every Snabbles Games game, free to play right here in your web browser.",
                f"{SITE}/arcade/", f"{SITE}/img/brand/og-1200x630.png") + f"""
<main class="wrap devlog-index arcade">
  <h1 class="kicker">Arcade</h1>
  <p class="lede">Every Snabbles game, free to play right here in your web browser. They're on <a href="https://snabbles.itch.io/">itch.io</a> too.</p>
  <div class="games">
{cards}
  </div>
</main>
""" + devlog.FOOT


PLAYER_JS = """<script>
// The game loads when it's asked for, so the page costs nothing until then, and the click gives the game the
// keyboard and lets it play sound.
const stage = document.querySelector('.arcade-stage'), start = stage.querySelector('.arcade-start');
const close = stage.querySelector('.arcade-close');
function run() {
  let f = stage.querySelector('iframe');
  if (f) return f;
  f = document.createElement('iframe');
  f.src = stage.dataset.src; f.title = stage.dataset.title;
  f.allow = 'autoplay; fullscreen; gamepad; xr-spatial-tracking; clipboard-write; screen-wake-lock';
  f.setAttribute('allowfullscreen', '');
  stage.insertBefore(f, close); start.remove(); f.focus();
  f.addEventListener('load', () => f.focus());
  return f;
}
start.addEventListener('click', run);
// Full screen: the browser's own where it has one (phones then turn to landscape where they allow it); where it
// hasn't (an iPhone's Safari keeps it for video) or it's refused, the game fills the window, with a close button.
function fill(on) {
  stage.classList.toggle('arcade-fill', on);
  document.documentElement.classList.toggle('arcade-filling', on);
  if (on) scrollTo(0, 0);
  stage.querySelector('iframe')?.focus();
}
document.querySelector('.arcade-full').addEventListener('click', () => {
  const f = run();
  const go = stage.requestFullscreen || stage.webkitRequestFullscreen;
  const can = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  if (!go || !can) { fill(true); return; }
  let p;
  try { p = go.call(stage, { navigationUI: 'hide' }); } catch (e) { fill(true); return; }
  Promise.resolve(p).then(() => {
    f.focus();
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  }, () => fill(true));
});
close.addEventListener('click', () => fill(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && stage.classList.contains('arcade-fill')) fill(false); });
</script>"""


def player_page(g, d, a):
    slug = g["slug"]
    src = f"/arcade/{slug}/play/" if a["how"] in ("hosted", "beta") else a["src"]
    poster = d["shots"][0] if d.get("shots") else None
    poster_html = f'<img src="/games/{slug}/{esc(poster)}" alt="">' if poster else ""
    itch = g.get("itch_url") or (games.ITCH + g["itch"] if g.get("itch") else None)
    links = f'<a class="btn ghost" href="/games/{slug}/">About the game</a>'
    if itch:
        links += f' <a class="btn ghost" href="{esc(itch)}">{esc(g.get("itch_label", "On itch.io"))}</a>'
    note = f'\n  <p class="lead">{esc(g["beta_note"])} Tell me what you think: <a href="mailto:dev@snabblesgames.com?subject=MANTIS%20beta">dev@snabblesgames.com</a></p>' if g.get("beta_note") else ""
    return head(f'Play {d["title"]} · Snabbles Games Arcade', d["tagline"], f"{SITE}/arcade/{slug}/",
                f"{SITE}/games/{slug}/og.jpg") + f"""
<main class="wrap arcade-player">
  <p class="kicker"><a href="/arcade/">Arcade</a></p>
  <h1>{esc(d["title"])}</h1>
  <div class="arcade-stage" style="aspect-ratio: {a["aspect"]}" data-src="{esc(src)}" data-title="{esc(d["title"])}">
    <button class="arcade-start" type="button" aria-label="Play {esc(d["title"])}">{poster_html}<span class="btn">Play</span></button>
    <button class="arcade-close" type="button" aria-label="Leave full screen">✕</button>
  </div>
  <p class="arcade-actions"><button class="btn arcade-full" type="button">Full screen</button> {links}</p>
  <p class="lead">{esc(d["tagline"])}</p>{note}
</main>
{PLAYER_JS}""" + devlog.FOOT


def build():
    es = entries()
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "index.html"), "w").write(index_page(es))
    n = 0
    for g, d, a in es:
        if not playable(g, a):
            continue
        if a["how"] == "own":  # arcade/<slug>/ is the game itself
            continue
        if a["how"] in ("hosted", "beta") and not os.path.exists(os.path.join(OUT, g["slug"], "play", "index.html")):
            sys.exit(f"{g['slug']}: no build in arcade/{g['slug']}/play/: run `python3 tools/arcade.py fetch {g['slug']}`")
        os.makedirs(os.path.join(OUT, g["slug"]), exist_ok=True)
        open(os.path.join(OUT, g["slug"], "index.html"), "w").write(player_page(g, d, a))
        n += 1
    print(f"built the arcade: {len(es)} games, {n} playable here")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "build"
    if cmd == "fetch":
        fetch(tuple(sys.argv[2:]))
    elif cmd == "build":
        build()
    else:
        sys.exit(__doc__)
