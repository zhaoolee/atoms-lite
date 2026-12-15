"""Validate project manifests before sending a build to the isolated Node worker."""

import asyncio
import json
import re

import httpx

from snapshot import BuildError, preview, unique_keys

PACKAGE = "package.json"
NAME = re.compile(r"(?:@[a-z0-9][a-z0-9_.-]*/)?[a-z0-9][a-z0-9_.-]*")
VERSION = re.compile(r"(?:[~^]?\d+(?:\.\d+){0,2}(?:-[\w.-]+)?|latest)")
build_lock = asyncio.Lock()


def dependencies_for(files):
    try:
        package = json.loads(files[PACKAGE], object_pairs_hook=unique_keys)
    except (ValueError, RecursionError):
        raise BuildError("package.json 不是完整的 JSON，请检查依赖清单。") from None
    if not isinstance(package, dict):
        raise BuildError("package.json 必须是对象。")
    allowed = {"name", "version", "private", "type", "dependencies", "devDependencies", "scripts"}
    if package.keys() - allowed:
        raise BuildError("package.json 含不支持的项目配置，请只声明项目名称、依赖和 Vite 命令。")
    scripts = package.get("scripts", {})
    commands = {"build": "vite build", "dev": "vite", "preview": "vite preview"}
    if not isinstance(scripts, dict) or any(k not in commands or commands[k] != v for k, v in scripts.items()):
        raise BuildError("构建环境只支持标准 Vite 命令，不能执行自定义 npm 脚本。")
    dev = package.get("devDependencies", {})
    if not isinstance(dev, dict) or dev.keys() - {"vite"}:
        raise BuildError("构建工具由平台提供，请将网页使用的 npm 包放入 dependencies。")
    deps = package.get("dependencies")
    if not isinstance(deps, dict) or not {"react", "react-dom"} <= deps.keys():
        raise BuildError("请在 package.json 的 dependencies 声明 react 和 react-dom。")
    if "vite" in deps:
        raise BuildError("Vite 由平台提供，请将它放入 devDependencies。")
    if len(deps) > 32:
        raise BuildError("直接依赖超过 32 个，请精简后重试。")
    for name, version in (deps | dev).items():
        if not NAME.fullmatch(name) or len(name) > 214 or name in ("node_modules", "constructor"):
            raise BuildError("npm 包名无效，请使用公开仓库中的包名。")
        if not isinstance(version, str) or len(version) > 64 or not VERSION.fullmatch(version):
            raise BuildError(f"{name} 需要 npm 版本号，例如 1.2.3 或 ^1.2.3。")
    return deps


async def compile_project(files, lock):
    body = {"files": files, "dependencies": dependencies_for(files), "lock": lock}
    try:
        async with build_lock, httpx.AsyncClient(timeout=85, trust_env=False) as client:
            response = await client.post("http://builder:8200/build", json=body)
            response.raise_for_status()
            data = response.json()
            if data.get("error"):
                raise BuildError(data["error"])
            return preview(data["files"]), data["lock"]
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise BuildError("Vite 构建服务不可用，请稍后重试。") from None
