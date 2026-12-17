# 发布与回滚检查单

适用于单机 Docker Compose 和 Nginx 部署。先确定目标域名、发布版本和上一可用版本，确认变更范围与数据库备份。仓库提供配置模板，运行凭证由部署环境单独注入。

## 准备交付物

1. 按[测试说明](../TOOLS/testing.md)运行独立测试栈。记录提交号、测试结果和未覆盖项。在运行中的开发容器执行 `docker compose exec -T web npm run build`，取出容器中的 `/app/dist`。
2. 按[生产 Compose 模板](../TOOLS/deploy/compose.yaml)的镜像名和目标架构准备 PostgreSQL 16、[API](../backend/Dockerfile)、[构建服务](../builder/Dockerfile)和[页面检查服务](../TOOLS/deploy/checker.Dockerfile)。下载代理复用构建服务镜像。
3. 检查服务以 `atoms-lite-node:22-bookworm-slim` 为基础镜像。在独立构建目录放入根目录的两个 npm 清单、`TOOLS/checker.mjs` 和 `TOOLS/deploy/`，保留相对路径。按需在该目录执行[依赖缓存脚本](../TOOLS/deploy/cache-debian.sh)，使用缓存时传入 `--build-arg PACKAGE_SOURCE=cached`。
4. 在目标机准备外部网络 `atoms-lite-edge`，将其网关配置为 `EDGE_GATEWAY`。注入镜像标签 `RELEASE`、数据库密码 `ATOMS_DB_PASSWORD` 和[运行配置](../.env.example)。复用数据卷时核对原数据库凭证。使用 `docker compose -f TOOLS/deploy/compose.yaml config --quiet` 校验配置，避免输出解析后的密钥。

## 切换与验收

- 先启动数据库、下载代理、构建和检查服务，健康检查通过后启动 API。确认 API 仅监听宿主机回环地址。
- 按目标环境修改 [Nginx 示例](../TOOLS/deploy/atoms-lite.conf)中的域名、证书路径、静态目录和代理端口。保留上一版静态文件，切换入口后运行 `nginx -t`，检查通过再重载。
- 从外部浏览器检查首页、登录、刷新、退出和未登录访问。再按 [D02–D04、D08](../DOCS/09-test-cases.md)验证生成、修改、重开与导出。真实生成会消耗模型额度。记录版本与结果，去除令牌、账号和项目私有内容。

## 回滚

如果健康检查、登录或已有项目读取失败，先检查旧镜像与当前数据库结构是否兼容。兼容时用相同 Compose 项目名恢复上一版镜像、静态入口和站点配置，再次检查登录及已有版本。若不兼容，暂停写入并评估数据恢复范围。保留原数据卷和故障现场。
