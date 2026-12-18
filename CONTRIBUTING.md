# 参与向晴

欢迎提问题、改进文案、修复缺陷和完善无障碍交互。提交问题时请注明系统、浏览器、复现步骤、预期和实际结果。截图请使用体验空间，避免附带真实公司、求职材料、账号或凭据。

可以先阅读 [安装说明](README.md) 和 [使用手册](docs/guide.md)，从独立分支开始修改。提交时请说明改动范围和验证方式，页面改动可附上桌面及手机效果。请保持变更聚焦，保留适用的第三方授权及来源。

## 开发与验证

- 前端位于 `client`，使用 React、Vite、Tailwind CSS、Radix UI、dnd kit、TanStack Query 和 Lucide。界面组件采用可直接编辑的源码，位于 `client/ui`。
- `server/api.ts` 提供 Fastify 接口，`server/commands.ts` 实现命令、版本校验、撤销和事务。`server/auth.ts` 管理账号，`server/models.ts` 限制本地推理，`client/model.ts` 管理浏览器配置，`shared/chat.ts` 校正日期，`server/worker.ts` 独立调度。`shared/domain.ts` 共享 TypeBox 数据契约和日历计算。
- `server/migrate.ts` 迁移账号和业务表。持久化使用 PostgreSQL 和 Drizzle SQL。计划按到期时间索引，Worker 通过行锁领取。唯一键由空间、规则和原发生日组成。工作进展、交付报告和单次例外保存在任务的 JSONB 字段中。
- `pnpm dev` 提供前端热更新，代理本机 4317 的后端。`pnpm check` 做类型检查，`pnpm test` 默认跑无模型单测。不要用个人数据库运行写入测试。
- 完整回归请在**独立的测试数据库**启动应用。让 `DATABASE_URL` 指向该数据库，`PORT=4328`，`SUNWARD_HOME` 指向单独的运行目录，然后执行 `pnpm start`。另一个终端将 `SUNWARD_TEST_DATABASE` 设为这个测试库连接串，执行 `pnpm test`。运行 `pnpm exec playwright install chromium` 和 `pnpm test:e2e` 检查接口和真实浏览器操作。也可以通过 `TEST_CHROME` 指定已安装的 Chrome。测试会创建多个账号并写入测试记录，测试站点默认为 127.0.0.1:4328。
- 在隔离的测试数据库和 4328 端口运行 `TEST_AI_GATEWAY=1 pnpm test:e2e`。浏览器测试通过 Playwright 拦截平台请求并模拟响应，无需真实密钥。
- `/api/health` 提供 API 和 Worker 心跳。模型名称代表配置，实际是否推理成功以对话中的处理方式为准。

## 提交前检查

- 使用锁文件安装依赖，运行 `pnpm build`、`pnpm test`。涉及账号、定时任务或数据库的变更还应验证多账号隔离和体验空间刷新重置。
- 请勿提交 `.local`、`.env`、数据库、密钥、模型权重、编辑器配置或个人导出数据。
- 不要在公开 Issue 中附上可利用的漏洞细节或真实令牌。若仓库启用了私密漏洞报告，请通过 Security 页的私密报告入口联系维护者。
