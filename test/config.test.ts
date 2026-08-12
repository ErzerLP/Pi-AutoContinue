import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, retryDelayMs } from "../src/config.js";

describe("retryDelayMs", () => {
	it("uses capped exponential backoff", () => {
		const config = { ...DEFAULT_CONFIG, jitter: 0 };

		expect(retryDelayMs(1, config)).toBe(3000);
		expect(retryDelayMs(2, config)).toBe(6000);
		expect(retryDelayMs(7, config)).toBe(120000);
		expect(retryDelayMs(8, config)).toBe(120000);
	});

	it("applies bounded jitter", () => {
		expect(retryDelayMs(1, DEFAULT_CONFIG, () => 0)).toBe(2400);
		expect(retryDelayMs(1, DEFAULT_CONFIG, () => 1)).toBe(3600);
	});
});
