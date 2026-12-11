# V6 修改与验收说明

日期：2026-12-07。分支：`codex/v6-public-copy`。

本轮按《桥申网站修改清单 v6（2026-12-07）》执行。**未部署、未开卖、未配置真实支付密钥、未修改公司法定名称、未新增题目或更新条目。**

## 改动文件

| 文件 | 改动 |
| --- | --- |
| `data/public-copy/about-v5.json` | 中英文正文各去掉一处确认标记；更新内部来源说明。全文对比确认其他正文逐字不变。 |
| `scripts/import-about-v5.mjs` | 再次导入原附录时清除同样的两处标记，避免旧导入工具把占位文案恢复。 |
| `app/[locale]/about/page.tsx` | 仅更新过时的内部注释；保留两种语言的路由和原有 noindex 元数据。 |
| `tests/unit/v4-public-copy.test.ts` | 更新旧的“必须保留标记”断言，改为保留完整价格句、不得渲染标记；保留转义和价格配置验证。 |
| `docs/EXECUTION_PLAN.md`、本文 | 记录执行进度、搜索范围、验收证据和限制。 |

中文保留：`对经济压力：考季卡 3 个月 ¥399，希望这个价格是普通家庭能负担的。`

英文保留：`For the cost: the Exam Season Pass is ¥399 for 3 months — a price we hope ordinary families can afford.`

Markdown 原有的粗体格式保留。页面继续使用原有服务端价格/时长渲染逻辑，本轮没有修改该逻辑。未改变关于页的正文、价格、时长、公司披露或搜索引擎收录策略。

## 搜索范围与结果

扫描 `app`、`components`、`lib`、`data`、`messages`、`public`、`i18n`，包含英文译文数据；排除测试和 source map。搜索大小写不敏感的 TODO/FIXME/WIP，以及 `待确认`、`请 Jose 确认`、`Jose to confirm`、`[TBC]`、`【待负责人确认】` 等。

待确认正文两处已清除；其他公开编辑占位未发现。宽泛关键词剩余 15 个文件、22 行代码，均属下列例外，未按普通文字直接渲染：

| 文件及行号 | 保留理由 |
| --- | --- |
| `lib/notify/index.ts:25` | 唯一保留的 TODO 内部注释，描述适配器后续工作；不渲染。 |
| `lib/applications/command-center-server.ts:50` | 内部任务状态 `TODO`。 |
| `lib/background/student-project-types.ts:36` | 阶段状态类型 `todo`。 |
| `lib/background/project-store.ts:7,80,101` | 阶段类型和默认状态；界面使用对应业务标签。 |
| `components/background/student-project-run.tsx:48,322` | 阶段默认值及状态操作参数。 |
| `components/background/project-detail.tsx:469` | 状态操作参数。 |
| `lib/tasks/store.ts:11,97` | 待办类型和内部默认状态。 |
| `lib/tasks/actions.ts:77` | 新建待办的内部状态。 |
| `app/[locale]/tasks/page.tsx:45` | 内部切换参数；旧 tasks 路由按既有配置跳回首页。 |
| `app/[locale]/timeline/page.tsx:18` | 状态样式键；旧 timeline 路由按既有配置跳回首页。 |
| `components/dashboard-hub.tsx:62,141` | 样式映射键，实际标签独立渲染。 |
| `components/status-badge.tsx:4,7,36` | 样式类型与样式键；用户标签为“计划中”等。 |
| `components/admin/question-studio.tsx:359` | 已鉴权管理后台的版权状态 UNKNOWN＝“待确认”，是实际业务选项，非编辑占位。 |
| `app/[locale]/admin/orders/page.tsx:7` | 已鉴权管理后台订单 pending 的真实业务状态。 |
| `app/[locale]/admin/orders/[id]/page.tsx:16` | 同上，订单详情真实状态。 |

导入脚本内的待移除字符串、测试中的负向断言，以及本验收文档/历史执行记录中的引用属于非公开审核材料，保留以便复现和防止回退。

## 验收

- 两篇完整正文与修改前逐字比较：只删除指定标记；通过。
- 原附录导入重放：生成的数据与本次 cleaned 数据完全一致；通过。
- 既有双语正文/HTML 转义/报价配置测试：3 项通过。
- 既有 V5 中英文页面合同回归：2 项通过；合计 5 项，保留报价、公司披露、关闭购买及 About noindex 约束。
- 改动文件 ESLint：通过，无错误或警告。
- 隔离生产构建：通过，编译、TypeScript 和全部 40 个静态页面生成成功。
- 本地中英文 About：均为 HTTP 200；每种语言检查 12 个 CSS/JS 等资源，全部成功。
- 本地 14 个页面：中英文 About、pricing、purchase、purchase/notice、privacy、terms、updates 全部 HTTP 200，无确认标记，保留公司披露；定价/购买页继续显示支付未开通。
- 两个旧题库更新地址：均为 308，分别跳转到对应语言的 `/updates`；未修改更新条目。
- 1440×900 桌面与 390×844 手机宽度：两种语言均保留价格句，无横向溢出，原有 noindex 保留；英文 main 正文无中文段落；桌面语言切换正常；浏览器控制台零错误、零警告。
- 构建产物：扫描 `.next-v6-build/static` 与 `server` 下 590 个 JS/JSON/HTML/RSC 文件，确认标记命中为零。内部状态值不按编辑占位删除。
- `git diff --check`：通过；仅保留用户原有的 tsconfig 排版差异，已移除构建自动添加的两项 include。

本地审核预览：[中文关于页](http://127.0.0.1:3167/zh-CN/about)、[英文关于页](http://127.0.0.1:3167/en/about)。该预览使用不可达的回环数据库地址，支付、AI、邮件和后台定时任务均禁用，不接触真实学生数据。

## 基线差异与限制

- 本轮没有取得公开关于页的新鲜 HTTP 结果：网络工具无法访问，直接 Node/curl 和浏览器请求均超时。不能把本地修改描述为线上已修复；未因此修改生产、防火墙或域名配置。
- 读取到的公开套餐/隐私网页缓存仍显示暂停购买、既有公司主体及 2026-11-28 隐私版本；缓存不代替实时核查。
- 现有开发基线含上一轮未发布的 Stripe 功能及较新的法律版本。v6 不改其代码、不开启支付、不改法律版本或公司名称，也不把它们视作本轮新上线内容。
- 用户原有 `tsconfig.json` 排版差异保留。本地日志、构建、临时复核文件不纳入交付源文件。

请 Jose 审核本轮文案清理；生产部署需要另外明确要求。

此前检查点未提交或推送 Git 提交，临时文件和构建不属于交付源码。

后续授权（2026-12-11）：用户明确同意提交 GitHub 并仅部署 Beta，包含文案清理、微信参数与钱包退款兼容修复；生产站继续保持原版本，正式付款不开启。实际发布结果另记。

发布结果（2026-12-11）：源码 `c31b3bb` 已推送并部署 Beta；完整 GitHub 验证及 18 项端到端测试通过。线上中英文共 14 个页面均返回 200，无上述确认标记，保留公司披露和 About noindex。About/购买页两种语言、390px/1440px 共 8 个视图无溢出或页面脚本错误，购买页 14 项资源全部成功。生产站继续为 `4cbe1ce`，未开启正式付款；两套数据库及图片/备份绑定保留。微信沙盒付款、会员、练习与退款结果见 `WECHAT_PAYMENT_ACCEPTANCE.md`。
