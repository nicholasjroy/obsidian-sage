export const MODELS = {
    "claude-fable-5-2": "Claude Fable 5.2",
    "claude-fable-5-1": "Claude Fable 5.1",
    "claude-opus-5-6": "Claude Opus 5.6",
    "claude-opus-5-5": "Claude Opus 5.5",
    "claude-opus-5": "Claude Opus 5",
    "claude-opus-4-8": "Claude Opus 4.8",
    "claude-opus-4-7": "Claude Opus 4.7",
    "claude-opus-4-6": "Claude Opus 4.6",
    "claude-sonnet-5-6": "Claude Sonnet 5.6",
    "claude-sonnet-5-5": "Claude Sonnet 5.5",
    "claude-sonnet-5": "Claude Sonnet 5",
    "claude-sonnet-4-6": "Claude Sonnet 4.6",
    "claude-haiku-5-5": "Claude Haiku 5.5",
    "claude-haiku-4-5": "Claude Haiku 4.5",
} as const;
export type ModelId = keyof typeof MODELS;
export const DEFAULT_MODEL: ModelId = "claude-opus-5-6";
export const DEFAULT_MAX_TOKENS = 16000;

export const MODELS_WITH_FALLBACK: ReadonlySet<ModelId> = new Set<ModelId>([
    "claude-fable-5-2",
    "claude-fable-5-1",
    "claude-opus-5-6",
    "claude-opus-5-5",
    "claude-opus-5",
    "claude-sonnet-5-6",
    "claude-sonnet-5-5",
]);

export const EFFORTS = {
    low: "Low",
    medium: "Medium",
    high: "High",
} as const;
export type Effort = keyof typeof EFFORTS;
export const DEFAULT_EFFORT: Effort = "medium";

export const MODELS_WITHOUT_EFFORT: ReadonlySet<ModelId> = new Set<ModelId>(["claude-haiku-4-5"]);
