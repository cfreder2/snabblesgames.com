"""One-off import of devlog posts already published on itch.io into devlog/<slug>/post.md.

usage: python3 tools/devlog_backfill.py GAME URL [GAME URL ...]

Each post keeps its title, date, image gallery and body. Images are downloaded next to the post.
The body stays HTML (Markdown allows it); new posts can be plain Markdown.
"""
import hashlib
import os
import re
import sys
import urllib.parse
import urllib.request

from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {"User-Agent": "Mozilla/5.0 (snabblesgames.com devlog import)"}
KEEP = {"p", "h1", "h2", "h3", "h4", "ul", "ol", "li", "a", "strong", "em", "b", "i", "img", "blockquote",
        "code", "pre", "br", "hr", "iframe", "table", "thead", "tbody", "tr", "th", "td", "figure", "figcaption", "span", "div"}
ATTRS = {"a": {"href"}, "img": {"src", "alt"}, "iframe": {"src", "width", "height", "allowfullscreen"}}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def save_image(url, folder):
    path = urllib.parse.urlparse(url).path
    ext = os.path.splitext(urllib.parse.unquote(path))[1].lower() or ".png"
    if ext not in (".png", ".jpg", ".jpeg", ".gif", ".webp"):
        ext = ".png"
    name = "img-" + hashlib.sha1(url.encode()).hexdigest()[:10] + ext
    dest = os.path.join(folder, name)
    if not os.path.exists(dest):
        open(dest, "wb").write(get(url))
    return name


def clean(node, folder):
    for tag in node.find_all(True):
        if tag.name in ("script", "style", "svg"):
            tag.decompose()
            continue
        if tag.name not in KEEP:
            tag.unwrap()
            continue
        keep = ATTRS.get(tag.name, set())
        for k in list(tag.attrs):
            if k not in keep:
                del tag.attrs[k]
        if tag.name == "img" and tag.get("src"):
            tag["src"] = save_image(tag["src"], folder)
            tag["loading"] = "lazy"
        if tag.name == "a" and tag.get("href"):
            # the account was renamed; send old links straight to the new name
            tag["href"] = tag["href"].replace("://cfreder2.itch.io", "://snabbles.itch.io")
        if tag.name == "iframe" and not re.match(r"https://(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)/", tag.get("src", "")):
            tag.decompose()
    # itch wraps everything in spans/divs: drop the empty ones
    for tag in node.find_all(["span", "div"]):
        tag.unwrap()
    return node.decode_contents().strip()


def import_post(game, url):
    soup = BeautifulSoup(get(url), "html.parser")
    col = soup.select_one(".primary_column")
    title = col.select_one(".post_header h1").get_text().strip()
    title = re.sub(r"\s{2,}", " ", title)
    meta = col.select_one(".post_meta span[title]")["title"]
    date = re.match(r"\d{4}-\d\d-\d\d", meta).group(0)
    published = re.search(r"published at ([\d\- :]+)", meta)
    stamp = (published.group(1) if published else meta).strip()
    slug = url.rstrip("/").rsplit("/", 1)[-1]
    folder = os.path.join(ROOT, "devlog", slug)
    os.makedirs(folder, exist_ok=True)

    gallery = []
    for a in col.select(".post_images a[href]"):
        gallery.append(save_image(a["href"], folder))
    body = clean(col.select_one(".post_body"), folder)

    fm = [
        "---",
        f"title: {title}",
        f"date: {date}",
        f"published: {stamp} UTC",
        f"game: {game}",
        f"itch: {url}",
    ]
    if gallery:
        fm.append("gallery: " + ", ".join(gallery))
    fm.append("---")
    open(os.path.join(folder, "post.md"), "w").write("\n".join(fm) + "\n\n" + body + "\n")
    size = sum(os.path.getsize(os.path.join(folder, f)) for f in os.listdir(folder))
    print(f"{date}  {game:16} {slug}  ({len(gallery)} gallery, {size // 1024} KB)")


if __name__ == "__main__":
    args = sys.argv[1:]
    for game, url in zip(args[::2], args[1::2]):
        import_post(game, url)
