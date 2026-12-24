import { App, ExtraButtonComponent, PluginSettingTab, SecretComponent, Setting } from "obsidian";
import type SagePlugin from "./main";
import { MODELS, ModelId, DEFAULT_MODEL, EFFORTS, Effort, DEFAULT_EFFORT, DEFAULT_MAX_TOKENS, DEFAULT_PROMPT } from "./model";

export type SelectionStyle = "none" | "highlight" | "wikilink";
export type ConceptAlias = "icon" | "title";

export interface SageSettings {
    conceptsFolder: string;
    selectionStyle: SelectionStyle;
    conceptAlias: ConceptAlias;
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
    selectionStyle: "none",
    conceptAlias: "title",
    apiKeySecret: "",
    contextBefore: 1000,
    contextAfter: 1000,
    model: DEFAULT_MODEL,
    effort: DEFAULT_EFFORT,
    maxTokens: DEFAULT_MAX_TOKENS,
    prompt: DEFAULT_PROMPT,
};

export class SageSettingTab extends PluginSettingTab {
    plugin: SagePlugin;

    constructor(app: App, plugin: SagePlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        this.containerEl.empty();

        new Setting(this.containerEl)
            .setName("Concepts folder")
            .setDesc("Name of the folder where concept notes are created (vault root if blank).")
            .addText((text) =>
                text
                    .setPlaceholder("Concepts")
                    .setValue(this.plugin.settings.conceptsFolder)
                    .onChange(async (value) => {
                        this.plugin.settings.conceptsFolder = value.trim();
                        await this.plugin.saveSettings();
                    })
            )
            .addExtraButton(this.resetButton("conceptsFolder"));

        new Setting(this.containerEl)
            .setName("Selection style")
            .setDesc((() => {
                const frag = document.createDocumentFragment();
                frag.appendText("Display style of the selected text after a concept is created. ");
                frag.createEl("em", {
                    text:
                        'Warning: "Highlight" breaks existing highlights in the selected text, ' +
                        'and "Wikilink" breaks math rendering.',
                });
                return frag;
            })())
            .addDropdown((dropdown) =>
                dropdown
                    .addOptions({
                        none: "None",
                        highlight: "Highlight",
                        wikilink: "Wikilink",
                    })
                    .setValue(this.plugin.settings.selectionStyle)
                    .onChange(async (value) => {
                        this.plugin.settings.selectionStyle = value as SelectionStyle;
                        await this.plugin.saveSettings();
                    })
            )
            .addExtraButton(this.resetButton("selectionStyle"));

        new Setting(this.containerEl)
            .setName("Concept alias")
            .setDesc("Display name of the concept wikilink.")
            .addDropdown((dropdown) =>
                dropdown
                    .addOptions({
                        icon: "🌿",
                        title: "Title",
                    })
                    .setValue(this.plugin.settings.conceptAlias)
                    .onChange(async (value) => {
                        this.plugin.settings.conceptAlias = value as ConceptAlias;
                        await this.plugin.saveSettings();
                    })
            )
            .addExtraButton(this.resetButton("conceptAlias"));

        this.addContextSetting("contextBefore", "Context before", "before");
        this.addContextSetting("contextAfter", "Context after", "after");

        new Setting(this.containerEl)
            .setName("Model")
            .setDesc("Anthropic model used to explain selections.")
            .addDropdown((dropdown) =>
                dropdown
                    .addOptions(MODELS)
                    .setValue(this.plugin.settings.model)
                    .onChange(async (value) => {
                        this.plugin.settings.model = value as ModelId;
                        await this.plugin.saveSettings();
                    })
            )
            .addExtraButton(this.resetButton("model"));

        new Setting(this.containerEl)
            .setName("Effort")
            .setDesc("How much the model thinks before answering. Lower is faster and cheaper.")
            .addDropdown((dropdown) =>
                dropdown
                    .addOptions(EFFORTS)
                    .setValue(this.plugin.settings.effort)
                    .onChange(async (value) => {
                        this.plugin.settings.effort = value as Effort;
                        await this.plugin.saveSettings();
                    })
            )
            .addExtraButton(this.resetButton("effort"));

        new Setting(this.containerEl)
            .setName("Max tokens")
            .setDesc("Upper bound on the model's output, including any thinking.")
            .addText((text) => {
                text.inputEl.type = "number";
                text.inputEl.min = "1";
                text
                    .setPlaceholder(String(DEFAULT_MAX_TOKENS))
                    .setValue(String(this.plugin.settings.maxTokens))
                    .onChange(async (value) => {
                        const n = Number.parseInt(value, 10);
                        this.plugin.settings.maxTokens = Number.isFinite(n) && n >= 1 ? n : DEFAULT_MAX_TOKENS;
                        await this.plugin.saveSettings();
                    });
            })
            .addExtraButton(this.resetButton("maxTokens"));

        new Setting(this.containerEl)
            .setName("Prompt")
            .setDesc("Instructions for how explanations are written.")
            .addTextArea((text) => {
                text.inputEl.rows = 10;
                text.inputEl.cols = 40;
                text
                    .setValue(this.plugin.settings.prompt)
                    .onChange(async (value) => {
                        this.plugin.settings.prompt = value;
                        await this.plugin.saveSettings();
                    });
            })
            .addExtraButton(this.resetButton("prompt"));

        new Setting(this.containerEl)
            .setName("API key")
            .setDesc("Anthropic API key used to explain selections.")
            .addComponent((el) =>
                new SecretComponent(this.app, el)
                    .setValue(this.plugin.settings.apiKeySecret)
                    .onChange(async (value) => {
                        this.plugin.settings.apiKeySecret = value;
                        await this.plugin.saveSettings();
                    })
            );
    }

    private addContextSetting(key: "contextBefore" | "contextAfter", name: string, side: string): void {
        new Setting(this.containerEl)
            .setName(name)
            .setDesc(`Maximum number of characters to include ${side} the selection.`)
            .addText((text) => {
                text.inputEl.type = "number";
                text.inputEl.min = "0";
                text
                    .setPlaceholder(String(DEFAULT_SETTINGS[key]))
                    .setValue(String(this.plugin.settings[key]))
                    .onChange(async (value) => {
                        const n = Number.parseInt(value, 10);
                        this.plugin.settings[key] = Number.isFinite(n) && n >= 0 ? n : 0;
                        await this.plugin.saveSettings();
                    });
            })
            .addExtraButton(this.resetButton(key));
    }

    private resetButton<K extends keyof SageSettings>(key: K) {
        return (button: ExtraButtonComponent) =>
            button
                .setIcon("rotate-ccw")
                .setTooltip("Reset to default")
                .onClick(async () => {
                    this.plugin.settings[key] = DEFAULT_SETTINGS[key];
                    await this.plugin.saveSettings();
                    this.display();
                });
    }
}