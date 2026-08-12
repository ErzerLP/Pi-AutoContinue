import type { AgentMessage } from "@earendil-works/pi-agent-core";

export interface ExtensionUI {
	setStatus(key: string, text: string | undefined): void;
	notify(message: string, level: "info" | "warning" | "error"): void;
}

export interface SessionEntry {
	type: string;
	message?: AgentMessage;
}

export interface ExtensionContext {
	ui: ExtensionUI;
	sessionManager: {
		getBranch(): SessionEntry[];
	};
	isIdle(): boolean;
	hasPendingMessages(): boolean;
}

export interface ExtensionCommandContext extends ExtensionContext {}

export interface ContextEvent {
	type: "context";
	messages: AgentMessage[];
}

export interface AgentSettledEvent {
	type: "agent_settled";
}

export interface InputEvent {
	type: "input";
	source: "interactive" | "rpc" | "extension";
}

export interface SessionStartEvent {
	type: "session_start";
}

export interface SessionShutdownEvent {
	type: "session_shutdown";
}

interface CommandOptions {
	description?: string;
	getArgumentCompletions?: (
		prefix: string,
	) => Array<{ value: string; label: string }> | null;
	handler(args: string, ctx: ExtensionCommandContext): Promise<void>;
}

export interface ExtensionAPI {
	on(
		event: "context",
		handler: (
			event: ContextEvent,
			ctx: ExtensionContext,
		) => { messages?: AgentMessage[] } | void,
	): void;
	on(
		event: "agent_settled",
		handler: (event: AgentSettledEvent, ctx: ExtensionContext) => void,
	): void;
	on(
		event: "input",
		handler: (event: InputEvent, ctx: ExtensionContext) => void,
	): void;
	on(
		event: "session_start",
		handler: (event: SessionStartEvent, ctx: ExtensionContext) => void,
	): void;
	on(
		event: "session_shutdown",
		handler: (event: SessionShutdownEvent, ctx: ExtensionContext) => void,
	): void;
	sendMessage<T>(
		message: {
			customType: string;
			content: string;
			display: boolean;
			details?: T;
		},
		options?: { triggerTurn?: boolean },
	): void;
	registerCommand(name: string, options: CommandOptions): void;
}
