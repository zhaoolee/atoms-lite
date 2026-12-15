"""Package only a saved version and a portable, sandboxed offline preview."""

from html import escape
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

from snapshot import ASSET, ENTRY, BuildError


def archive(files, page, number):
    output = BytesIO()
    offline = (
        '<!doctype html><meta charset="utf-8"><meta name="viewport" '
        'content="width=device-width,initial-scale=1">'
        f'<title>Atoms Lite · V{number}</title>'
        '<style>body{margin:0}iframe{display:block;border:0;width:100%;height:100dvh}</style>'
        '<iframe sandbox="allow-scripts" referrerpolicy="no-referrer" '
        f'title="项目预览" srcdoc="{escape(page)}"></iframe>'
    )
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as bundle:
        bundle.writestr("preview.html", offline)
        for path, content in files.items():
            if path != ENTRY and not ASSET.fullmatch(path):
                raise BuildError("源码路径无效，无法导出。")
            bundle.writestr("source/" + path, content)
        instructions = "直接用浏览器打开 preview.html 即可离线体验。source/ 包含这次保存的源码。"
        if "package.json" in files:
            # Generated JSX can use the automatic runtime without an explicit React import.
            bundle.writestr(
                "source/vite.config.mjs",
                "export default { esbuild: { jsx: 'automatic' }, base: './' }\n",
            )
            instructions += (
                "\n另附 vite.config.mjs 以支持自动 JSX 转换。检查源码和依赖后，"
                "在隔离环境用 Node 22.12+ 进入 source/，执行 npm install --ignore-scripts，"
                "再执行 npx vite@7.3.8 build。此操作按清单重新解析依赖，可能与原预览不同。"
            )
        bundle.writestr("README.txt", instructions + "\n")
    return output.getvalue()
