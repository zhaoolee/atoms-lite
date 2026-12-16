"""Generated paths are keys in a version snapshot, never host filesystem paths."""

import base64
import difflib
import json
import re
from html import escape
from html.parser import HTMLParser

ENTRY = "index.html"
ASSET = re.compile(r"(?:[\w-]+/){0,6}[\w-]+(?:\.[\w-]+)*\.(?:css|[jt]sx?|json|svg)")
MAX_FILES = 32
MAX_BYTES = 350_000
MAX_PREVIEW = 3_000_000
POLICY = (
    "default-src 'none'; script-src 'unsafe-inline'{assets}; style-src 'unsafe-inline'{assets}; "
    "img-src data: blob:; font-src data:; media-src data: blob:; "
    "base-uri 'none'; form-action 'none'; connect-src 'none'"
)


class BuildError(Exception):
    pass


class ModelFormatError(BuildError):
    """The model response cannot be parsed into a file patch."""


def unique_keys(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise BuildError("模型返回了重复的文件路径，请重试。")
    return obj


def apply_changes(result: str, previous: dict[str, str]) -> dict[str, str]:
    return parse_generation(result, previous)[0]


def valid_path(path):
    return (
        len(path) <= 160 and (path == ENTRY or ASSET.fullmatch(path))
        and "node_modules" not in path.split("/")
        and (path == "package.json" or not re.search(
            r"(^|/)(package(-lock)?\.json|[tj]sconfig\.json|[^/]+\.config\.[^/]+)$", path, re.I
        ))
    )


def parse_generation(result: str, previous: dict[str, str]):
    fenced = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", result, re.I | re.S)
    try:
        payload = json.loads(fenced[1] if fenced else result, object_pairs_hook=unique_keys)
    except (ValueError, RecursionError):
        raise ModelFormatError("模型未返回完整的项目文件，请缩小需求后重试。") from None
    if not isinstance(payload, dict) or not isinstance(payload.get("files"), dict):
        raise ModelFormatError("没有收到项目文件清单，请重试。")

    files = previous.copy()
    for path, content in payload["files"].items():
        if not valid_path(path):
            raise BuildError("文件路径无效，请使用项目内相对路径，不要写入配置文件或依赖目录。")
        if content is None:
            files.pop(path, None)
        elif isinstance(content, str) and "\x00" not in content:
            files[path] = content
        else:
            raise BuildError(f"{path} 的内容无效。")

    try:
        size = sum(len(s.encode()) for s in files.values())
    except UnicodeEncodeError:
        raise BuildError("文件包含无效的 Unicode 字符，请重试。") from None
    if len(files) > MAX_FILES or size > MAX_BYTES:
        raise BuildError(f"项目超过 {MAX_FILES} 个文件或 {MAX_BYTES // 1000} KB，请精简后重试。")
    if "package.json" not in files and any(
        path != ENTRY and not path.endswith((".js", ".css")) for path in files
    ):
        raise BuildError("使用 JSX、TypeScript 或模块资源时需要提供 package.json。")
    html = files.get(ENTRY, "").strip()
    if not re.match(r"(?:<!doctype\s+html\b|<html\b)", html, re.I) or not re.search(
        r"</html\s*>$", html, re.I
    ):
        raise BuildError("项目缺少完整的 index.html。")
    return files, payload.get("icon_path")


class Resources(HTMLParser):
    """Replace only static resource tags in the original HTML, preserving script order/defer."""

    def __init__(self, files):
        super().__init__(convert_charrefs=False)
        self.files = files
        self.source = files[ENTRY]
        self.lines = [0] + [m.end() for m in re.finditer("\n", self.source)]
        self.parts = []
        self.cursor = 0
        self.size = 0

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script" and "src" in attributes:
            key, suffix, mime = "src", ".js", "text/javascript"
        elif tag == "link" and "stylesheet" in (attributes.get("rel") or "").lower().split():
            key, suffix, mime = "href", ".css", "text/css"
        else:
            return
        path = (attributes.get(key) or "").strip().removeprefix("./")
        if path not in self.files or not path.endswith(suffix):
            raise BuildError(f"index.html 引用的资源不存在或路径无效：{path[:160] or key}")
        # Data URLs keep arbitrary source (including literal closing tags) out of HTML markup.
        data = base64.b64encode(self.files[path].encode()).decode()
        attributes[key] = f"data:{mime};charset=utf-8;base64,{data}"
        opening = "<" + tag + "".join(
            f' {name}="{escape(value or "")}"' for name, value in attributes.items()
        ) + ">"
        self.size += len(opening)
        if self.size > MAX_PREVIEW:
            raise BuildError("预览内容过大，请减少重复引用。")
        line, column = self.getpos()
        start = self.lines[line - 1] + column
        self.parts.extend((self.source[self.cursor:start], opening))
        self.cursor = start + len(self.get_starttag_text())

    def render(self):
        self.feed(self.source)
        self.close()
        return "".join(self.parts) + self.source[self.cursor:]


# An iframe srcdoc inherits the embedding page's base URI. A plain href="#post"
# would otherwise replace the preview with the workspace instead of changing its hash.
HASH_NAVIGATION = """<script data-atoms-navigation>
window.addEventListener('click', event => {
  const link = event.target.closest?.('a[href^="#"]')
  if (!link || event.defaultPrevented) return
  event.preventDefault()
  const hash = link.getAttribute('href')
  location.hash = hash
  if (hash === '#') window.scrollTo(0, 0)
  else document.getElementById(hash.slice(1))?.scrollIntoView()
})
</script>"""


def with_navigation(page):
    # Also upgrade already bundled React snapshots, without rebuilding them.
    policy = page.find('<meta http-equiv="Content-Security-Policy"')
    if policy == -1:
        raise BuildError("预览缺少内容安全策略。")
    start = page.index(">", policy) + 1
    if page.startswith(HASH_NAVIGATION, start):
        return page
    return page[:start] + HASH_NAVIGATION + page[start:]


def preview(files, *, stored=False):
    # Old single-file versions ran verbatim under an inline-only policy. Keep that behavior
    # on reopen/restore, even for ignored external tags. Always validate new candidates.
    single = len(files) == 1
    source = files[ENTRY] if stored and single else Resources(files).render()
    policy = POLICY.format(assets="" if single else " data:")
    page = (
        '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" '
        f'content="{policy}">' + re.sub(r"^\s*<!doctype[^>]*>", "", source, flags=re.I)
    )
    page = with_navigation(page)
    if len(page.encode()) > MAX_PREVIEW:
        raise BuildError("预览内容过大，请精简后重试。")
    return page


def changed_paths(old, files):
    paths = (path for path in old.keys() | files.keys() if old.get(path) != files.get(path))
    return sorted(paths, key=lambda name: (name != ENTRY, name))


def changes_between(old, files):
    changes = {}
    for path in changed_paths(old, files):
        before = "a/" + path if path in old else "/dev/null"
        after = "b/" + path if path in files else "/dev/null"
        lines = difflib.unified_diff(
            old.get(path, "").splitlines(keepends=True),
            files.get(path, "").splitlines(keepends=True),
            before, after, lineterm="\n",
        )
        status = "added" if path not in old else "deleted" if path not in files else "modified"
        diff = "".join(
            line if line.endswith("\n") else line + "\n\\ No newline at end of file\n"
            for line in lines
        )
        # Empty files have no hunks, but still need headers in the combined diff.
        changes[path] = {"status": status, "diff": diff or f"--- {before}\n+++ {after}\n"}
    return changes
