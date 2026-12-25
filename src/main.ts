import { Plugin } from "obsidian";
import { SageSettings, DEFAULT_SETTINGS, SageSettingTab } from "./settings";
import { registerCommands } from "./commands";
import { selectionTracker } from "./selection";

export default class SagePlugin extends Plugin {
    settings!: SageSettings;

    async onload() {
        await this.loadSettings();
        this.addSettingTab(new SageSettingTab(this.app, this));
        this.registerEditorExtension(selectionTracker);

        registerCommands(this);
    }

    onunload() {}

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData()) as SageSettings;
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }
}
