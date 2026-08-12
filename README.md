# Pi AutoContinue

一个面向 [Pi](https://pi.dev/) 的自动续跑扩展。当模型响应因客户端超时、网络波动或流传输异常而中断时，扩展会在 Pi 自身的重试流程结束后，自动发起一个新的恢复回合，让代理基于当前会话和工作区状态继续原任务。

扩展采用严格的传输错误白名单。安全策略拦截、内容过滤、鉴权失败、配额或账单问题、无效请求以及未知错误都不会触发自动续跑。

## 安装

直接从 GitHub 安装：

```bash
pi install https://github.com/ErzerLP/Pi-AutoContinue
```

安装完成后重启 Pi。也可以不安装，只在当前运行中临时加载：

```bash
pi -e git:github.com/ErzerLP/Pi-AutoContinue
```

更新或卸载：

```bash
pi update --extensions
pi remove https://github.com/ErzerLP/Pi-AutoContinue
```

> Pi 扩展拥有与当前用户相同的系统权限。安装第三方扩展前，请先检查其源码。

## 工作方式

扩展监听 `agent_settled` 事件。只有当 Pi 已完成内置重试、自动压缩和后续消息处理，并且确认不会继续运行时，扩展才会判断是否需要恢复，避免与 Pi 自身的错误恢复机制重复执行。

以下明确的客户端传输故障可以触发自动续跑：

- 请求超时，例如 `Request timed out`、`ETIMEDOUT`
- 请求发送失败，例如 `fetch failed`
- DNS 解析失败，例如 `ENOTFOUND`、`EAI_AGAIN`
- 连接丢失、拒绝或重置，例如 `ECONNRESET`、`ECONNREFUSED`
- socket 意外关闭或 `socket hang up`
- WebSocket 异常关闭
- 响应流在终止事件到达前意外结束

以下情况不会触发自动续跑：

- 仅出现 `429`、`5xx`、`service unavailable` 或笼统的 provider error
- 安全策略、内容过滤、moderation、prohibited content
- 身份认证、授权或 API Key 错误
- 配额、用量限制或账单错误
- 参数无效、上下文超限以及其他未知错误
- 用户主动中止的回合

阻断条件始终优先于传输错误。即使同一条错误同时包含 `content_filter` 和 `timeout`，扩展也不会续跑。

## 重试策略

默认最多执行 8 次扩展级恢复，使用带 20% 随机抖动的指数退避：

```text
3s -> 6s -> 12s -> 24s -> 48s -> 96s -> 120s -> 120s
```

等待期间出现以下情况时，当前恢复会被取消：

- 用户提交了新消息
- Pi 已经开始新的运行
- 消息队列中已有待处理内容
- 会话被新建、恢复、分叉或关闭
- 扩展被重新加载或手动关闭

## 恢复提示

触发恢复时，扩展以结构化自定义消息发送以下提示，而不是模拟用户输入：

```text
上一次响应因客户端网络或流传输中断而未能完成。请基于当前会话上下文和工作区实际状态，继续完成用户原任务。

继续前先检查已有进展，避免重复执行已经完成的命令、写入或外部操作。结果不确定时先验证当前状态。不要解释中断原因或重新总结任务，直接从未完成处继续执行并完成验证。
```

该提示要求代理先检查实际状态，降低重复执行写文件、提交、部署或外部请求等副作用操作的风险。

## 上下文清理

Pi 会话文件采用追加写入，扩展无法通过公开 API 物理删除其中的 JSONL 记录。为避免连续恢复污染模型上下文，本扩展会在每次模型请求前生成清理后的上下文：

- 恢复过程中只保留最新一条恢复提示
- 隐藏当前恢复周期中重复出现的已识别传输错误
- 恢复成功、被中止或遇到非传输错误后，隐藏所有恢复提示
- 保留安全策略、鉴权、配额、无效请求和未知错误等终止信息

原始会话文件仍保留完整审计记录，但冗余恢复消息不会继续发送给模型。

## 命令

```text
/autocontinue status  查看状态和当前重试次数
/autocontinue on      启用自动续跑
/autocontinue off     禁用并取消当前恢复
/autocontinue retry   立即重试最新的传输错误
/autocontinue reset   清空当前重试状态
```

`retry` 只在最新一条助手消息属于已识别传输错误时生效。用户输入会优先接管控制权，并取消等待中的自动恢复。

## 限制

本扩展恢复的是同一 Pi 进程内中断的代理回合，不负责重启 Pi 进程。如果 Pi 进程退出、终端关闭或机器断网导致进程终止，需要另行使用进程守护工具。

网络中断前执行的操作可能已经成功，但响应未能返回。因此恢复提示只要求代理从当前状态继续，不会假设上一项操作失败并直接重复执行。

## 开发

环境要求：Node.js 20 或更高版本。

```bash
git clone https://github.com/ErzerLP/Pi-AutoContinue.git
cd Pi-AutoContinue
npm install
npm run check
npm test
npm run build
```
