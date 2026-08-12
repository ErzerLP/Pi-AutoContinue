import type { AssistantMessage } from "@earendil-works/pi-ai";

const BLOCKED_ERROR_PATTERN = new RegExp(
	[
		"safety",
		"content[ _-]?(?:policy|filter)",
		"moderation",
		"policy violation",
		"responsible[ _-]?ai[ _-]?policy",
		"prohibited(?:_content)?",
		"blocked (?:prompt|by)",
		"unsafe content",
		"harmful content",
		"refusal",
		"jailbreak",
		"authentication",
		"unauthorized",
		"forbidden",
		"invalid api key",
		"insufficient_quota",
		"quota exceeded",
		"billing",
	].join("|"),
	"i",
);

const TRANSPORT_ERROR_PATTERN = new RegExp(
	[
		"request timed out",
		"timed? out",
		"timeout",
		"network error",
		"connection error",
		"connection refused",
		"connection lost",
		"connection reset",
		"reset before headers",
		"socket hang up",
		"socket connection was closed",
		"fetch failed",
		"getaddrinfo",
		"ENOTFOUND",
		"EAI_AGAIN",
		"other side closed",
		"upstream connect",
		"websocket (?:stream )?closed",
		"websocket error",
		"stream ended without",
		"stream ended before",
		"stream closed before",
		"http2 request did not get a response",
		"terminated",
		"ECONNRESET",
		"ETIMEDOUT",
		"ECONNREFUSED",
	].join("|"),
	"i",
);

export function isRecoverableTransportError(
	message: AssistantMessage,
): boolean {
	if (message.stopReason !== "error" || !message.errorMessage) {
		return false;
	}

	if (BLOCKED_ERROR_PATTERN.test(message.errorMessage)) {
		return false;
	}

	return TRANSPORT_ERROR_PATTERN.test(message.errorMessage);
}
