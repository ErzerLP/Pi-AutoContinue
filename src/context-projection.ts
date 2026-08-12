import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { RECOVERY_MESSAGE_TYPE } from "./constants.js";
import { isRecoverableTransportError } from "./error-classifier.js";

export interface RecoveryDetails {
	attempt: number;
	maxAttempts: number;
	anchorTimestamp: number;
}

interface RecoveryCycle {
	anchorTimestamp: number;
	firstPromptIndex: number;
	latestPromptIndex: number;
	terminalIndex?: number;
}

function isRecoveryMessage(message: AgentMessage): boolean {
	return (
		message.role === "custom" && message.customType === RECOVERY_MESSAGE_TYPE
	);
}

function recoveryAnchor(message: AgentMessage): number | undefined {
	if (!isRecoveryMessage(message) || message.role !== "custom") {
		return undefined;
	}

	const details = message.details as Partial<RecoveryDetails> | undefined;
	return typeof details?.anchorTimestamp === "number"
		? details.anchorTimestamp
		: undefined;
}

function findRecoveryCycles(messages: AgentMessage[]): RecoveryCycle[] {
	const cycles: RecoveryCycle[] = [];

	for (let index = 0; index < messages.length; index++) {
		const anchorTimestamp = recoveryAnchor(messages[index]);
		if (anchorTimestamp === undefined) continue;

		const current = cycles.at(-1);
		if (current?.anchorTimestamp === anchorTimestamp) {
			current.latestPromptIndex = index;
		} else {
			cycles.push({
				anchorTimestamp,
				firstPromptIndex: index,
				latestPromptIndex: index,
			});
		}
	}

	for (let cycleIndex = 0; cycleIndex < cycles.length; cycleIndex++) {
		const cycle = cycles[cycleIndex];
		const nextCycleStart =
			cycles[cycleIndex + 1]?.firstPromptIndex ?? messages.length;

		for (
			let index = cycle.latestPromptIndex + 1;
			index < nextCycleStart;
			index++
		) {
			const message = messages[index];
			if (
				message.role === "assistant" &&
				!isRecoverableTransportError(message)
			) {
				cycle.terminalIndex = index;
				break;
			}
		}
	}

	return cycles;
}

export function projectRecoveryContext(
	messages: AgentMessage[],
	activeRecovery = false,
): AgentMessage[] {
	const cycles = findRecoveryCycles(messages);
	if (cycles.length === 0) return messages;

	const latestCycle = cycles.at(-1)!;

	return messages.filter((message, index) => {
		if (isRecoveryMessage(message)) {
			return (
				activeRecovery &&
				latestCycle.terminalIndex === undefined &&
				index === latestCycle.latestPromptIndex
			);
		}

		if (message.role !== "assistant" || !isRecoverableTransportError(message)) {
			return true;
		}

		return !cycles.some(
			(cycle) =>
				message.timestamp >= cycle.anchorTimestamp &&
				index < (cycle.terminalIndex ?? messages.length),
		);
	});
}
