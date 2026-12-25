import { requestUrl } from "obsidian";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
// Beta: when a safety classifier declines a request, Anthropic retries it on another model.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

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

const MODELS_WITH_FALLBACK: ReadonlySet<ModelId> = new Set<ModelId>([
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

const MODELS_WITHOUT_EFFORT: ReadonlySet<ModelId> = new Set<ModelId>(["claude-haiku-4-5"]);

const SYSTEM_PROMPT = `You are Sage, an assistant embedded in the user's note-taking app. Your role is to explain selected passages from their notes.

The user will provide instructions and a passage to explain, possibly with surrounding context from their notes. Use the context to disambiguate the selection's meaning, but focus your explanation on the selected text only.

Always follow these format rules:
- Begin with a single line containing a 3-6 word title for the concept, in title case. No markdown formatting, no surrounding quotes, no trailing punctuation. Write the explanation below it.
- Write directly. No preamble like "Great question" or "Here's an explanation."
- Format responses as markdown for rendering in Obsidian.
- Render any math with MathJax: $inline$ and $$display$$.`;

export const DEFAULT_PROMPT = `Use clear, intuitive language that helps the user understand technical concepts.

Structure the explanation as:
1. A 2-3 sentence TL;DR that captures the core idea in plain language.
2. 3-4 short paragraphs of elaboration, each beginning with a bold run-in subheading. Explain the selection without merely restating it.

If the selection contains equations, break them down, show canonical forms, or work through simple derivations.`;

interface AnthropicTextBlock {
    type: "text";
    text: string;
}

// A reply also holds thinking and fallback blocks, which carry no text.
type AnthropicContentBlock = AnthropicTextBlock | { type: string };

interface AnthropicMessagesResponse {
    model: string;
    content: AnthropicContentBlock[];
    stop_reason: string | null;
    usage?: { iterations?: { type: string }[] | null };
}

export interface SelectionContext {
    leading: string;
    trailing: string;
}

export interface ExplainOptions {
    model: ModelId;
    effort: Effort;
    maxTokens: number;
    prompt: string;
    context?: SelectionContext;
}

export interface ExplainResult {
    title: string;
    body: string;
    // The model that answered if the selected one declined.
    fallbackModel: string | null;
}

// Anthropic's own message if the reply has one, otherwise the whole reply.
function errorMessage(text: string): string {
    try {
        return (JSON.parse(text) as { error: { message?: string } }).error.message ?? text;
    } catch {
        return text;
    }
}

export async function explain(
    selection: string,
    apiKey: string,
    options: ExplainOptions,
): Promise<ExplainResult> {
    if (!apiKey) throw new Error("Missing Anthropic API key.");
    if (!selection.trim()) throw new Error("Selection is empty.");

    const { leading = "", trailing = "" } = options.context ?? {};
    const blocks = [options.prompt];
    if (leading) blocks.push(`<context_before>\n${leading}\n</context_before>`);
    blocks.push(`<selection>\n${selection}\n</selection>`);
    if (trailing) blocks.push(`<context_after>\n${trailing}\n</context_after>`);
    const prompt = blocks.join("\n\n");

    const sendEffort = !MODELS_WITHOUT_EFFORT.has(options.model);
    const useFallback = MODELS_WITH_FALLBACK.has(options.model);

    const response = await requestUrl({
        url: ANTHROPIC_MESSAGES_URL,
        method: "POST",
        contentType: "application/json",
        headers: {
            "x-api-key": apiKey,
            "anthropic-version": ANTHROPIC_VERSION,
            ...(useFallback && { "anthropic-beta": FALLBACK_BETA }),
        },
        body: JSON.stringify({
            model: options.model,
            max_tokens: options.maxTokens,
            system: SYSTEM_PROMPT,
            messages: [{ role: "user", content: prompt }],
            ...(sendEffort && { output_config: { effort: options.effort } }),
            ...(useFallback && { fallbacks: "default" }),
        }),
        throw: false,
    });

    if (response.status < 200 || response.status >= 300) {
        throw new Error(`Anthropic API error ${response.status}: ${errorMessage(response.text)}`);
    }

    const data = response.json as AnthropicMessagesResponse;
    if (data.stop_reason === "refusal") throw new Error("The model declined this request.");
    if (data.stop_reason === "max_tokens") throw new Error("Max tokens limit reached.");

    const fullText = data.content
        .filter((block): block is AnthropicTextBlock => block.type === "text")
        .map((block) => block.text)
        .join("")
        .trim();
    if (!fullText) throw new Error("The model returned an empty response.");

    const usedFallback = data.usage?.iterations?.some((entry) => entry.type === "fallback_message");
    const fallbackModel = usedFallback ? data.model : null;

    const newlineIdx = fullText.indexOf("\n");
    if (newlineIdx === -1) {
        return { title: "", body: fullText, fallbackModel };
    }

    const rawTitle = fullText.slice(0, newlineIdx);
    const body = fullText.slice(newlineIdx + 1).trim();

    const title = rawTitle
        .replace(/^#+\s*/, "")
        .replace(/^\*+|\*+$/g, "")
        .replace(/^\p{Pi}|\p{Pf}$/gu, "")
        .replace(/^title\s*:\s*/i, "")
        .trim();

    return { title, body, fallbackModel };
}
