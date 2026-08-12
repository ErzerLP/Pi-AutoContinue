# pi-auto-continue

A Pi extension that automatically continues an interrupted task after a recognized client transport failure.

It waits until Pi has exhausted its built-in retry and compaction behavior, then starts a new turn with a small recovery prompt. It does not retry upstream safety blocks, authentication failures, quota failures, invalid requests, or unknown errors.

## Install

Install this checkout as a local Pi package:

```bash
pi install /absolute/path/to/pi-auto-continue
```

For this workspace:

```bash
pi install /mnt/c/Users/hujiaxing/orca/workspaces/pi-autocontinue/scad
```

Restart Pi after installation. For one temporary run:

```bash
pi -e /mnt/c/Users/hujiaxing/orca/workspaces/pi-autocontinue/scad
```

Pi packages run with full system access. Review the extension source before installing it.

## Behavior

The extension listens to `agent_settled`, so Pi's built-in retry and automatic compaction run first. It only continues errors containing explicit transport indicators such as:

- request timeout or `ETIMEDOUT`
- `fetch failed`
- DNS failures such as `ENOTFOUND` and `EAI_AGAIN`
- connection reset/refused/lost and socket closure
- WebSocket closure
- a provider stream ending before its terminal event

The extension deliberately does not continue based only on `429`, `5xx`, `service unavailable`, or generic provider error text. Pi's built-in retry remains responsible for those responses.

Blocking indicators always override transport indicators. Messages mentioning safety policy, content filters, moderation, prohibited content, authentication, authorization, API keys, quota, or billing are never continued even if the same message also contains words such as `timeout`.

The default retry delays are exponential with 20% jitter, capped at two minutes, with at most eight extension-level attempts.

## Recovery prompt

The model receives this prompt:

```text
上一次响应因客户端网络或流传输中断而未能完成。请基于当前会话上下文和工作区实际状态，继续完成用户原任务。

继续前先检查已有进展，避免重复执行已经完成的命令、写入或外部操作。结果不确定时先验证当前状态。不要解释中断原因或重新总结任务，直接从未完成处继续执行并完成验证。
```

Recovery prompts are structured custom messages, not simulated user input.

## Context cleanup

Pi session files are append-only, so extensions cannot physically delete JSONL entries through the public API. Before every provider request, this extension projects a cleaned context:

- while recovering, only the latest recovery prompt is visible;
- repeated recognized transport errors from that recovery cycle are hidden;
- after success or a terminal non-transport error, all recovery prompts are hidden;
- upstream safety, authentication, quota, invalid-request, and unknown errors remain visible.

The raw session file retains the append-only audit trail, but redundant recovery records are not sent to the model.

## Commands

```text
/autocontinue status
/autocontinue on
/autocontinue off
/autocontinue retry
/autocontinue reset
```

`retry` only works when the latest assistant message is a recognized transport error. User input cancels a pending automatic retry and hands control back to the user.

## Development

```bash
npm install
npm run check
npm test
npm run build
```
