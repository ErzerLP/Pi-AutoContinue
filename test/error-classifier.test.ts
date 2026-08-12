import { describe, expect, it } from "vitest";
import { isRecoverableTransportError } from "../src/error-classifier.js";
import { assistant } from "./helpers.js";

describe("isRecoverableTransportError", () => {
	it.each([
		"Error: Request timed out.",
		"TypeError: fetch failed",
		"read ECONNRESET",
		"getaddrinfo EAI_AGAIN api.example.com",
		"socket hang up",
		"WebSocket stream closed before response.completed",
		"Anthropic stream ended before message_stop",
		"HTTP2 request did not get a response",
	])("accepts explicit transport failure: %s", (error) => {
		expect(isRecoverableTransportError(assistant("error", error, 1))).toBe(
			true,
		);
	});

	it.each([
		"429 Too Many Requests",
		"503 Service Unavailable",
		"Provider returned error",
		"Invalid request",
		"Context window exceeded",
		"Unauthorized: invalid API key",
		"insufficient_quota",
	])("rejects non-transport failure: %s", (error) => {
		expect(isRecoverableTransportError(assistant("error", error, 1))).toBe(
			false,
		);
	});

	it.each([
		"Request blocked by content_filter after timeout",
		"PROHIBITED_CONTENT: stream ended before message_stop",
		"responsible_ai_policy violation: request timed out",
		"Moderation rejected prompt after connection reset",
	])("lets upstream blocking override transport words: %s", (error) => {
		expect(isRecoverableTransportError(assistant("error", error, 1))).toBe(
			false,
		);
	});

	it("rejects aborted and successful messages", () => {
		expect(
			isRecoverableTransportError(assistant("aborted", "timeout", 1)),
		).toBe(false);
		expect(isRecoverableTransportError(assistant("stop", undefined, 1))).toBe(
			false,
		);
	});
});
