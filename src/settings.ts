import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import type SagePlugin from "./main";
import { MODELS, ModelId, DEFAULT_MODEL, EFFORTS, Effort, DEFAULT_EFFORT, DEFAULT_MAX_TOKENS } from "./llm/model";
import { DEFAULT_PROMPT } from "./llm/prompts";

export const LINK_STYLES = {
    selection: "Selected text",
    icon: "🌱",
    title: "Note title",
    none: "None",
} as const;
export type LinkStyle = keyof typeof LINK_STYLES;

export interface SageSettings {
    conceptsFolder: string;
    linkStyle: LinkStyle;
    apiKeySecret: string;
    contextBefore: number;
    contextAfter: number;
    model: ModelId;
    effort: Effort;
    maxTokens: number;
    prompt: string;
}

export const DEFAULT_SETTINGS: SageSettings = {
    conceptsFolder: "concepts",
    linkStyle: "title",
    apiKeySecret: "",
    contextBefore: 1000,
    contextAfter: 1000,
    model: DEFAULT_MODEL,
    effort: DEFAULT_EFFORT,
    maxTokens: DEFAULT_MAX_TOKENS,
    prompt: DEFAULT_PROMPT,
};

function numberControl(key: "contextBefore" | "contextAfter" | "maxTokens", min: number) {
    return {
        type: "number" as const,
        key,
        min,
        placeholder: String(DEFAULT_SETTINGS[key]),
        defaultValue: DEFAULT_SETTINGS[key],
        validate: (n: number) => (Number.isInteger(n) && n >= min ? undefined : `Enter a whole number of at least ${min}.`),
    };
}

// Characters that break paths or links, or a leading dot.
const INVALID_FOLDER = /[#^[\]:*?"<>|]|(^|[\\/])\./;

export class SageSettingTab extends PluginSettingTab {
    plugin: SagePlugin;

    constructor(app: App, plugin: SagePlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    getSettingDefinitions(): SettingDefinitionItem<keyof SageSettings>[] {
        return [
            {
                name: "Concepts folder",
                desc: "Name of the folder where concept notes are created (vault root if blank).",
                control: {
                    type: "text",
                    key: "conceptsFolder",
                    placeholder: "Concepts",
                    validate: (path) =>
                        INVALID_FOLDER.test(path)
                            ? 'Folder names cannot start with a period or contain # ^ [ ] : * ? " < > |'
                            : undefined,
                },
            },
            {
                name: "Link style",
                desc: createFragment((frag) => {
                    frag.appendText("What the link to the concept note shows. ");
                    frag.createEl("em", {
                        text: 'Warning: "Selected text" breaks math rendering and cannot link text that contains "[[ ]]".',
                    });
                }),
                control: { type: "dropdown", key: "linkStyle", options: LINK_STYLES },
            },
            {
                name: "Context before",
                desc: "Maximum number of characters to include before the selection.",
                control: numberControl("contextBefore", 0),
            },
            {
                name: "Context after",
                desc: "Maximum number of characters to include after the selection.",
                control: numberControl("contextAfter", 0),
            },
            {
                name: "Model",
                desc: "Anthropic model used to explain selections.",
                control: { type: "dropdown", key: "model", options: MODELS },
            },
            {
                name: "Effort",
                desc: "How much the model thinks before answering. Lower is faster and cheaper.",
                control: { type: "dropdown", key: "effort", options: EFFORTS },
            },
            {
                name: "Max tokens",
                desc: "Upper bound on the model's output, including any thinking.",
                control: numberControl("maxTokens", 1),
            },
            {
                name: "Prompt",
                desc: "Instructions for how explanations are written.",
                control: { type: "textarea", key: "prompt", rows: 10 },
            },
            {
                name: "API key",
                desc: "Anthropic API key used to explain selections.",
                control: { type: "secret", key: "apiKeySecret" },
            },
            {
                name: "Reset all settings",
                desc: "Restore every setting to its default, except the API key.",
                render: (setting) => {
                    let confirming = false;
                    setting.addButton((button) =>
                        button.setButtonText("Reset").setDestructive().onClick(async () => {
                            if (!confirming) {
                                confirming = true;
                                button.setButtonText("Confirm reset");
                                return;
                            }
                            const { apiKeySecret } = this.plugin.settings;
                            this.plugin.settings = { ...DEFAULT_SETTINGS, apiKeySecret };
                            await this.plugin.saveSettings();
                            this.update();
                        })
                    );
                },
            },
        ];
    }
}