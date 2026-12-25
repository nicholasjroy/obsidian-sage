import { requestUrl } from "obsidian";
import { ModelId, Effort, MODELS_WITH_FALLBACK, MODELS_WITHOUT_EFFORT } from "./model";
import { SYSTEM_PROMPT } from "./prompts";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
// Beta: when a safety classifier declines a request, Anthropic retries it on another model.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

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

// The first line of the reply is the title; the rest is the explanation.
function splitTitle(text: string): { title: string; body: string } {
    const newlineIdx = text.indexOf("\n");
    if (newlineIdx === -1) {
        return { title: "", body: text };
    }

    const rawTitle = text.slice(0, newlineIdx);
    const body = text.slice(newlineIdx + 1).trim();

    const title = rawTitle
        .replace(/^#+\s*/, "")
        .replace(/^\*+|\*+$/g, "")
        .replace(/^\p{Pi}|\p{Pf}$/gu, "")
        .replace(/^title\s*:\s*/i, "")
        .trim();

    return { title, body };
}

export async function explain(
    selection: string,
    apiKey: string,
    options: ExplainOptions,
): Promise<ExplainResult> {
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

    return { ...splitTitle(fullText), fallbackModel };
}
