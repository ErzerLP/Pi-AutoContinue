export interface AutoContinueConfig {
	enabled: boolean;
	maxAttempts: number;
	baseDelayMs: number;
	maxDelayMs: number;
	jitter: number;
}

export const DEFAULT_CONFIG: AutoContinueConfig = {
	enabled: true,
	maxAttempts: 8,
	baseDelayMs: 3000,
	maxDelayMs: 120000,
	jitter: 0.2,
};

export function retryDelayMs(
	attempt: number,
	config: AutoContinueConfig,
	random = Math.random,
): number {
	const exponential = Math.min(
		config.maxDelayMs,
		config.baseDelayMs * 2 ** Math.max(0, attempt - 1),
	);
	const jitterFactor = 1 + (random() * 2 - 1) * config.jitter;
	return Math.max(0, Math.round(exponential * jitterFactor));
}
