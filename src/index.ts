import type {
	AgentSettledEvent,
	ContextEvent,
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
	InputEvent,
	SessionEntry,
	SessionShutdownEvent,
	SessionStartEvent,
} from "./pi-api.js";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { DEFAULT_CONFIG, retryDelayMs } from "./config.js";
import { RECOVERY_MESSAGE_TYPE, RECOVERY_PROMPT } from "./constants.js";
import {
	projectRecoveryContext,
	type RecoveryDetails,
} from "./context-projection.js";
import { isRecoverableTransportError } from "./error-classifier.js";

interface RecoveryState {
	attempt: number;
	anchorTimestamp?: number;
	timer?: ReturnType<typeof setTimeout>;
	generation: number;
	enabled: boolean;
}

function findLastAssistant(
	entries: SessionEntry[],
): AssistantMessage | undefined {
	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index];
		const message = entry.type === "message" ? entry.message : undefined;
		if (message?.role === "assistant") return message;
	}

	return undefined;
}

function clearTimer(state: RecoveryState): void {
	state.generation++;
	if (state.timer) clearTimeout(state.timer);
	state.timer = undefined;
}

function resetCycle(state: RecoveryState): void {
	clearTimer(state);
	state.attempt = 0;
	state.anchorTimestamp = undefined;
}

function setStatus(ctx: ExtensionContext, text?: string): void {
	ctx.ui.setStatus("pi-auto-continue", text);
}

export default function autoContinueExtension(pi: ExtensionAPI): void {
	const config = DEFAULT_CONFIG;
	const state: RecoveryState = {
		attempt: 0,
		generation: 0,
		enabled: config.enabled,
	};

	function stopRecovery(ctx: ExtensionContext, notice?: string): void {
		resetCycle(state);
		setStatus(ctx);
		if (notice) ctx.ui.notify(notice, "warning");
	}

	function sendRecovery(
		ctx: ExtensionContext,
		message: AssistantMessage,
	): void {
		if (!state.enabled || !ctx.isIdle() || ctx.hasPendingMessages()) {
			stopRecovery(ctx);
			return;
		}

		state.anchorTimestamp ??= message.timestamp;
		const details: RecoveryDetails = {
			attempt: state.attempt,
			maxAttempts: config.maxAttempts,
			anchorTimestamp: state.anchorTimestamp,
		};

		setStatus(
			ctx,
			`auto-continue: starting ${state.attempt}/${config.maxAttempts}`,
		);
		pi.sendMessage(
			{
				customType: RECOVERY_MESSAGE_TYPE,
				content: RECOVERY_PROMPT,
				display: true,
				details,
			},
			{ triggerTurn: true },
		);
	}

	function scheduleRecovery(
		ctx: ExtensionContext,
		message: AssistantMessage,
		immediate = false,
	): void {
		if (!state.enabled || state.timer) return;

		if (state.attempt >= config.maxAttempts) {
			stopRecovery(
				ctx,
				`Auto-continue stopped after ${config.maxAttempts} transport retries.`,
			);
			return;
		}

		state.anchorTimestamp ??= message.timestamp;
		state.attempt++;
		const delay = immediate ? 0 : retryDelayMs(state.attempt, config);
		const generation = state.generation;

		setStatus(
			ctx,
			`auto-continue: ${state.attempt}/${config.maxAttempts} in ${Math.ceil(delay / 1000)}s`,
		);

		state.timer = setTimeout(() => {
			state.timer = undefined;
			if (generation !== state.generation) return;
			sendRecovery(ctx, message);
		}, delay);
	}

	pi.on("context", (event: ContextEvent) => ({
		messages: projectRecoveryContext(event.messages, state.attempt > 0),
	}));

	pi.on("agent_settled", (_event: AgentSettledEvent, ctx: ExtensionContext) => {
		clearTimer(state);
		setStatus(ctx);

		const lastAssistant = findLastAssistant(ctx.sessionManager.getBranch());
		if (!lastAssistant) return;

		if (isRecoverableTransportError(lastAssistant)) {
			scheduleRecovery(ctx, lastAssistant);
			return;
		}

		if (lastAssistant.stopReason === "error" && state.attempt > 0) {
			stopRecovery(
				ctx,
				"Auto-continue stopped because the latest error is not a recognized transport failure.",
			);
			return;
		}

		resetCycle(state);
	});

	pi.on("input", (event: InputEvent, ctx: ExtensionContext) => {
		if (event.source !== "extension" && (state.timer || state.attempt > 0)) {
			stopRecovery(ctx);
		}
	});

	pi.on("session_start", (_event: SessionStartEvent, ctx: ExtensionContext) => {
		resetCycle(state);
		setStatus(ctx);
	});

	pi.on(
		"session_shutdown",
		(_event: SessionShutdownEvent, ctx: ExtensionContext) => {
			resetCycle(state);
			setStatus(ctx);
		},
	);

	pi.registerCommand("autocontinue", {
		description:
			"Manage transport-error auto-continue (status|on|off|retry|reset)",
		getArgumentCompletions: (prefix: string) => {
			const options = ["status", "on", "off", "retry", "reset"];
			const matches = options.filter((option) => option.startsWith(prefix));
			return matches.length
				? matches.map((value) => ({ value, label: value }))
				: null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const command = args.trim().toLowerCase() || "status";

			if (command === "status") {
				const waiting = state.timer ? "waiting" : "idle";
				ctx.ui.notify(
					`Auto-continue is ${state.enabled ? "on" : "off"}; ${waiting}; attempts ${state.attempt}/${config.maxAttempts}.`,
					"info",
				);
				return;
			}

			if (command === "on") {
				state.enabled = true;
				ctx.ui.notify("Auto-continue enabled.", "info");
				return;
			}

			if (command === "off") {
				state.enabled = false;
				stopRecovery(ctx);
				ctx.ui.notify("Auto-continue disabled.", "info");
				return;
			}

			if (command === "reset") {
				resetCycle(state);
				setStatus(ctx);
				ctx.ui.notify("Auto-continue retry state reset.", "info");
				return;
			}

			if (command === "retry") {
				clearTimer(state);
				const lastAssistant = findLastAssistant(ctx.sessionManager.getBranch());
				if (!lastAssistant || !isRecoverableTransportError(lastAssistant)) {
					ctx.ui.notify(
						"The latest assistant message is not a recognized transport error.",
						"warning",
					);
					return;
				}
				scheduleRecovery(ctx, lastAssistant, true);
				return;
			}

			ctx.ui.notify(
				"Usage: /autocontinue [status|on|off|retry|reset]",
				"warning",
			);
		},
	});
}
