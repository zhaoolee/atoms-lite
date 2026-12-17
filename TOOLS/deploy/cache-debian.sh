#!/usr/bin/env bash
# Run in a private, disposable release build directory on the amd64 server.
set -euo pipefail
test -f TOOLS/deploy/checker.Dockerfile
umask 077
mkdir debs
jobs=()
cat > debs/list <<'LIST'
deb file:/packages/debian bookworm main
deb file:/packages/debian-security bookworm-security main
deb file:/packages/debian bookworm-updates main
LIST
for name in debian/dists/bookworm debian/dists/bookworm-updates debian-security/dists/bookworm-security; do
 mkdir -p "debs/$name/main/binary-amd64"
 for sub in InRelease main/binary-amd64/Packages.xz; do
   (curl -fsSL --max-time 30 --retry 2 "https://mirrors.ustc.edu.cn/$name/$sub" -o "debs/$name/$sub") &
   jobs+=("$!")
 done
done
for job in "${jobs[@]}"; do wait "$job"; done
docker run --rm --network none -v "$PWD/debs:/packages:ro" atoms-lite-node:22-bookworm-slim sh -ec 'cp /packages/list /etc/apt/sources.list; mv /etc/apt/sources.list.d/debian.sources /tmp/; apt-get update >&2; apt-get --print-uris --no-install-recommends -y install ca-certificates chromium-headless-shell fonts-wqy-zenhei' > debs/plan


python3 - <<'PY'
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
from urllib.parse import unquote

sources = [
    line.split("'")[1].removeprefix("file:/packages/")
    for line in Path("debs/plan").read_text().splitlines()
    if line.startswith("'file:/packages/")
]
if not sources:
    raise RuntimeError("Empty Debian package list")


def fetch(url):
    path = Path("debs") / unquote(url)
    if not path.resolve().is_relative_to(Path("debs").resolve()) or path.suffix != ".deb":
        raise ValueError("Unexpected package path")
    path.parent.mkdir(parents=True, exist_ok=True)
    for mirror in ("mirrors.ustc.edu.cn", "mirrors.aliyun.com", "deb.debian.org"):
        cmd = ["curl", "-fsSL", "--max-time", "90", f"https://{mirror}/{url}", "-o", str(path)]
        if subprocess.run(cmd).returncode == 0:
            return
    raise RuntimeError(f"Missing package: {url}")


with ThreadPoolExecutor(6) as pool:
    print(len(list(pool.map(fetch, sources))), "packages ready for signed apt installation")
PY
