import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { describe, expect, it } from "vitest";
import { RECOVERY_MESSAGE_TYPE } from "../src/constants.js";
import { projectRecoveryContext } from "../src/context-projection.js";
import { assistant, recovery, user } from "./helpers.js";

function recoveryCount(messages: AgentMessage[]): number {
	return messages.filter(
		(message) =>
			message.role === "custom" && message.customType === RECOVERY_MESSAGE_TYPE,
	).length;
}

describe("projectRecoveryContext", () => {
	it("keeps only the latest prompt and removes repeated transport errors", () => {
		const messages: AgentMessage[] = [
			user("original task", 1),
			assistant("error", "Request timed out", 10),
			recovery(1, 10, 11),
			assistant("error", "socket hang up", 20),
			recovery(2, 10, 21),
		];

		const projected = projectRecoveryContext(messages, true);

		expect(recoveryCount(projected)).toBe(1);
		expect(projected).not.toContain(messages[1]);
		expect(projected).not.toContain(messages[3]);
		expect(projected.at(-1)).toBe(messages[4]);
	});

	it("removes all recovery prompts after a successful response", () => {
		const messages: AgentMessage[] = [
			user("original task", 1),
			assistant("error", "Request timed out", 10),
			recovery(1, 10, 11),
			assistant("stop", undefined, 20),
		];

		const projected = projectRecoveryContext(messages, false);

		expect(recoveryCount(projected)).toBe(0);
		expect(projected).not.toContain(messages[1]);
		expect(projected).toContain(messages[3]);
	});

	it("keeps a policy error that terminates a recovery cycle", () => {
		const policyError = assistant(
			"error",
			"content_filter blocked the prompt after timeout",
			20,
		);
		const messages: AgentMessage[] = [
			user("original task", 1),
			assistant("error", "Request timed out", 10),
			recovery(1, 10, 11),
			policyError,
		];

		const projected = projectRecoveryContext(messages, false);

		expect(recoveryCount(projected)).toBe(0);
		expect(projected).toContain(policyError);
	});

	it("keeps old cycle errors hidden when a later recovery cycle starts", () => {
		const firstError = assistant("error", "socket hang up", 10);
		const secondError = assistant("error", "Request timed out", 30);
		const messages: AgentMessage[] = [
			user("first task", 1),
			firstError,
			recovery(1, 10, 11),
			assistant("stop", undefined, 20),
			user("second task", 25),
			secondError,
			recovery(1, 30, 31),
		];

		const projected = projectRecoveryContext(messages, true);

		expect(projected).not.toContain(firstError);
		expect(projected).not.toContain(secondError);
		expect(recoveryCount(projected)).toBe(1);
		expect(projected.at(-1)).toBe(messages.at(-1));
	});

	it.each([
		assistant("stop", undefined, 20),
		assistant("aborted", "Request was aborted", 20),
		assistant("error", "content_filter blocked the prompt after timeout", 20),
	])(
		"does not remove a transport error after a terminal response",
		(terminal) => {
			const laterError = assistant("error", "Request timed out", 30);
			const messages: AgentMessage[] = [
				user("first task", 1),
				assistant("error", "socket hang up", 10),
				recovery(1, 10, 11),
				terminal,
				user("second task", 25),
				laterError,
			];

			const projected = projectRecoveryContext(messages, false);

			expect(projected).toContain(laterError);
		},
	);
});
