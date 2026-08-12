import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { AssistantMessage, StopReason } from "@earendil-works/pi-ai";
import { RECOVERY_MESSAGE_TYPE } from "../src/constants.js";
import type { RecoveryDetails } from "../src/context-projection.js";

const usage = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

export function assistant(
	stopReason: StopReason,
	errorMessage: string | undefined,
	timestamp: number,
): AssistantMessage {
	return {
		role: "assistant",
		content: [],
		api: "test",
		provider: "test",
		model: "test",
		usage,
		stopReason,
		errorMessage,
		timestamp,
	};
}

export function recovery(
	attempt: number,
	anchorTimestamp: number,
	timestamp: number,
): AgentMessage {
	const details: RecoveryDetails = {
		attempt,
		maxAttempts: 8,
		anchorTimestamp,
	};

	return {
		role: "custom",
		customType: RECOVERY_MESSAGE_TYPE,
		content: "continue",
		display: true,
		details,
		timestamp,
	};
}

export function user(text: string, timestamp: number): AgentMessage {
	return { role: "user", content: text, timestamp };
}
