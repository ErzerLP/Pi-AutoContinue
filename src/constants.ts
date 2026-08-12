export const RECOVERY_MESSAGE_TYPE = "pi-auto-continue/recovery";

export const RECOVERY_PROMPT = [
	"上一次响应因客户端网络或流传输中断而未能完成。请基于当前会话上下文和工作区实际状态，继续完成用户原任务。",
	"",
	"继续前先检查已有进展，避免重复执行已经完成的命令、写入或外部操作。结果不确定时先验证当前状态。不要解释中断原因或重新总结任务，直接从未完成处继续执行并完成验证。",
].join("\n");
