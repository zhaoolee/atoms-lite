"""Create a reviewable source distribution without local history or operational material."""
from hashlib import sha256
from pathlib import Path
import posixpath
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
ALLOW = """
.dockerignore .env.example .gitignore README.md GUIDE.md AGENTS.md
DOCS/README.md DOCS/FEATURES.md DOCS/atoms-help-center.md
DOCS/01-product.md DOCS/02-mvp.md DOCS/03-ui-design.md DOCS/04-architecture.md
DOCS/05-agent.md DOCS/06-data-model.md DOCS/07-testing.md DOCS/08-roadmap.md
DOCS/09-test-cases.md DOCS/10-delivery.md MEMORY/decisions.md PROMPTS/deploy-to-production.md
TOOLS/package-source.py TOOLS/deploy/atoms-lite.conf TOOLS/deploy/compose.yaml
TOOLS/deploy/cache-debian.sh TOOLS/deploy/checker.Dockerfile
README.assets/6cce8a9763feb3e64e1d236654ca19f9c25b8396c66fe7ce6babfe5765f94a17.png
README.assets/6efb6928d3afa30796a58505c11a7a5dddfa555150d5228fc4b5fa7bd9dd48fc.png
README.assets/784307e46932b42a512b84763dbc262105d5bcf95071b7aeac7819eb17113399.gif
README.assets/a2d638d3d82b5c1fddef997c696433daadd17bb676db4bc63952030cabb6a9f6.gif
README.assets/e6cd9136d9bb22e2bcfeb1f7c1db912cd2c6dfafd28af8f5817f1c9164cbe11d.gif
compose.yaml compose.test.yaml package.json package-lock.json playwright.config.mjs
frontend/.dockerignore frontend/Dockerfile frontend/package.json frontend/package-lock.json
frontend/index.html frontend/vite.config.js frontend/src/*.jsx frontend/src/*.js
frontend/src/*.css frontend/tests/e2e/*.spec.mjs
backend/.dockerignore backend/Dockerfile backend/requirements.txt backend/schema.sql
backend/*.py backend/tests/test_*.py backend/tests/integration/*.spec.mjs
backend/skills/atoms-lite/SKILL.md backend/skills/atoms-lite/agents/openai.yaml
backend/skills/atoms-lite/scripts/atoms.py
builder/Dockerfile builder/*.mjs TOOLS/browser.Dockerfile TOOLS/checker.mjs
TOOLS/test-login.mjs TOOLS/test-target.mjs TOOLS/testing.md
DOCS/screenshots/login.png DOCS/screenshots/login-interaction.png
DOCS/screenshots/projects.png DOCS/screenshots/live-preview.png
DOCS/screenshots/source-code.png DOCS/screenshots/code-diff.png
DOCS/screenshots/skill-install.png DOCS/screenshots/build-pip.png
""".split()


# The internal checkout keeps operational notes at these paths. Only the
# reviewed editions, also present directly in a public clone, may ship.
PUBLIC_HEADINGS = {
    "DOCS/10-delivery.md": "# 交付验收记录",
    "MEMORY/decisions.md": "# 工程决策记录",
    "PROMPTS/deploy-to-production.md": "# 发布与回滚检查单",
}
DEMO = "README.assets/a2d638d3d82b5c1fddef997c696433daadd17bb676db4bc63952030cabb6a9f6.gif"
DEMO_SHA256 = "e23fccc275976f904c15e6c8f700427932ce4fc72829dc51b74d3ca789ebe493"


def content(path):
    source = ROOT / path
    if path in PUBLIC_HEADINGS:
        reviewed = ROOT / "TOOLS/public" / path
        if reviewed.exists():
            if reviewed.resolve() != reviewed:
                raise ValueError(path)
            source = reviewed
        if source.read_text().splitlines()[0] != PUBLIC_HEADINGS[path]:
            raise ValueError(f"Missing public edition: {path}")
    data = source.read_bytes()
    if path == DEMO and sha256(data).hexdigest() != DEMO_SHA256:
        raise ValueError("Review the demo recording before distribution")
    if path == "TOOLS/deploy/atoms-lite.conf":
        data = data.replace(b"atoms-lite.v2fy.com", b"app.example.com")
    return data


def check_links(files):
    """Catch omitted documents and assets before writing a release."""
    for name, data in files.items():
        if not name.endswith(".md"):
            continue
        for link in re.findall(r"\]\(([^)]+)\)", data.decode()):
            if link.startswith(("#", "https:", "http:", "mailto:")):
                continue
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), link.split("#")[0]))
            if target not in files and not any(p.startswith(target + "/") for p in files):
                raise ValueError(f"{name}: missing {link}")


def package():
    files = set()
    for pattern in ALLOW:
        paths = list(ROOT.glob(pattern))
        if not paths:
            raise ValueError(pattern)
        for path in paths:
            if path.resolve() != path or not path.is_file():
                raise ValueError(path)
            files.add(path.relative_to(ROOT).as_posix())
    checked = {path: content(path) for path in sorted(files)}
    check_links(checked)
    output = ROOT / "dist" / "atoms-lite-source.zip"
    output.parent.mkdir(exist_ok=True)
    with ZipFile(output, "w") as z:
        for path in checked:
            info = ZipInfo("atoms-lite/" + path)
            info.external_attr = 0o100644 << 16
            z.writestr(info, checked[path], compress_type=ZIP_DEFLATED)
    print(len(files), "files", output, sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    package()
