import type SagePlugin from "../main";
import { explainSelection } from "./explainSelection";

export function registerCommands(plugin: SagePlugin) {
    plugin.registerEvent(
        plugin.app.workspace.on("editor-menu", (menu, editor) => {
            if (!editor.getSelection()) return;
            menu.addItem((item) =>
                item.setTitle("Explain selection")
                    .setIcon("sprout")
                    .onClick(() => explainSelection(plugin, editor))
            );
        })
    );

    plugin.addCommand({
        id: "explain-selection",
        name: "Explain selection",
        icon: "sprout",
        editorCheckCallback: (checking, editor) => {
            if (!editor.getSelection()) return false;
            if (!checking) void explainSelection(plugin, editor);
            return true;
        },
    });
}
