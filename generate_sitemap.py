"""Generate sitemap.xml from the assembled GitHub Pages output."""

import argparse
from pathlib import Path
from urllib.parse import quote, urljoin, urlparse
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent
BASE_URL = "https://arthurjwh.github.io/GLOW/"
SITEMAP_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9"
EXCLUDED_DIRS = {".git", ".venv", "build", "dist", "node_modules"}
EXCLUDED_FILES = {"404.html"}


def public_page_urls(site_dir: Path, base_url: str) -> list[str]:
    """Return canonical URLs for HTML pages present in the deployed site."""
    base = base_url.rstrip("/") + "/"
    urls = []

    for html_path in site_dir.rglob("*.html"):
        relative_path = html_path.relative_to(site_dir)
        if any(part in EXCLUDED_DIRS or part.startswith(".") for part in relative_path.parts[:-1]):
            continue
        if html_path.name in EXCLUDED_FILES:
            continue

        if relative_path.as_posix() == "index.html":
            page_path = ""
        elif html_path.name == "index.html":
            page_path = relative_path.parent.as_posix().rstrip("/") + "/"
        else:
            page_path = quote(relative_path.as_posix(), safe="/-._~")

        urls.append(urljoin(base, page_path))

    return sorted(set(urls))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--site-dir",
        type=Path,
        default=ROOT / "_site",
        help="assembled Pages output directory (default: _site)",
    )
    parser.add_argument("--base-url", default=BASE_URL, help="canonical site URL")
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "sitemap.xml",
        help="output sitemap path (default: repository-root sitemap.xml)",
    )
    args = parser.parse_args()

    site_dir = args.site_dir.resolve()
    if site_dir == ROOT or not site_dir.is_dir():
        parser.error(f"site output directory does not exist or is the repository root: {site_dir}")

    parsed_base = urlparse(args.base_url)
    if parsed_base.scheme not in {"http", "https"} or not parsed_base.netloc:
        parser.error(f"base URL must be an absolute HTTP(S) URL: {args.base_url}")

    urls = public_page_urls(site_dir, args.base_url)
    if not urls:
        parser.error(f"no public HTML pages found in {site_dir}")

    urlset = ElementTree.Element("urlset", xmlns=SITEMAP_NAMESPACE)
    for url in urls:
        entry = ElementTree.SubElement(urlset, "url")
        ElementTree.SubElement(entry, "loc").text = url

    ElementTree.indent(urlset, space="  ")
    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    ElementTree.ElementTree(urlset).write(
        output,
        encoding="UTF-8",
        xml_declaration=True,
    )
    print(f"{output.name} written with {len(urls)} URLs from {site_dir}")


if __name__ == "__main__":
    main()
