import { Editor, Notice, normalizePath } from "obsidian";
import type SagePlugin from "../main";
import { explain } from "../llm/anthropic";
import { expandEditorSelectionToWords, getContextAround, trackSelection } from "../selection";
import { createConceptNote, quoteCallout, sanitizeFilename } from "../note";
import { insertLink } from "../link";

const truncate = (s: string, max = 50): string => {
    const flat = s.replace(/\s+/g, " ").trim();
    if (flat.length <= max) return flat;
    let cut = max - 3;
    while (cut < flat.length && /\w/.test(flat.charAt(cut))) cut++;
    return cut >= flat.length ? flat : flat.slice(0, cut) + "...";
};

// The result hides the spinner.
function showSpinner(text: string): () => void {
    const notice = new Notice("", 0);
    const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
    let frame = 0;
    const renderSpinner = () => notice.setMessage(`${frames[frame]} ${text}`);
    renderSpinner();
    const spinner = window.setInterval(() => {
        frame = (frame + 1) % frames.length;
        renderSpinner();
    }, 80);
    return () => {
        window.clearInterval(spinner);
        notice.hide();
    };
}

export async function explainSelection(plugin: SagePlugin, editor: Editor) {
    const { app, settings } = plugin;

    expandEditorSelectionToWords(editor);
    const selection = editor.getSelection();
    if (!selection.trim()) return;

    const from = editor.getCursor("from");
    const to = editor.getCursor("to");
    const sourceFile = app.workspace.getActiveFile();

    const {
        conceptsFolder,
        linkStyle,
        apiKeySecret,
        contextBefore,
        contextAfter,
        model,
        effort,
        maxTokens,
        prompt,
    } = settings;
    const folder = conceptsFolder.trim();
    if (linkStyle === "selection" && /\[\[|\]\]/.test(selection)) {
        new Notice('Sage: cannot link a selection that contains "[[ ]]".');
        return;
    }
    const apiKey = apiKeySecret ? app.secretStorage.getSecret(apiKeySecret) : null;
    if (!apiKey) {
        new Notice("Sage: input an API key in settings.");
        return;
    }

    const context = getContextAround(editor, from, to, contextBefore, contextAfter);
    const stopTracking = trackSelection(editor, from, to);
    const hideSpinner = showSpinner(`Sage: explaining "${truncate(selection)}"`);

    const normalizedFolder = folder ? normalizePath(folder) : "";
    let title: string;
    try {
        const result = await explain(selection, apiKey, { model, effort, maxTokens, prompt, context });
        if (result.fallbackModel) {
            new Notice(`Sage: ${model} declined this request. Answered by ${result.fallbackModel} instead.`);
        }

        const fallbackTitle = Math.random().toString(36).slice(2, 10);
        title = sanitizeFilename(result.title, fallbackTitle);
        const content = `${quoteCallout(selection)}\n\n${result.body}`;
        await createConceptNote(app, normalizedFolder, title, content, sourceFile);
    } catch (err) {
        stopTracking();
        new Notice(`Sage: ${err instanceof Error ? err.message : String(err)}`);
        return;
    } finally {
        hideSpinner();
    }

    insertLink(editor, stopTracking(), selection, linkStyle, normalizedFolder, title);
}
