import { Editor, Notice, normalizePath } from "obsidian";
import type SagePlugin from "../main";
import {
    truncate,
    expandEditorSelectionToWords,
    wrapWikilink,
    quoteCallout,
    getContextAround,
    sanitizeFilename,
} from "../utils";
import { explain, ExplainResult } from "../anthropic";
import { trackSelection } from "../track";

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

    const notice = new Notice("", 0);
    const baseText = `Sage: explaining "${truncate(selection)}"`;
    const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
    let frame = 0;
    const renderSpinner = () => notice.setMessage(`${frames[frame]} ${baseText}`);
    renderSpinner();
    const spinner = window.setInterval(() => {
        frame = (frame + 1) % frames.length;
        renderSpinner();
    }, 80);

    let result: ExplainResult;
    try {
        result = await explain(selection, apiKey, { model, effort, maxTokens, prompt, context });
    } catch (err) {
        stopTracking();
        new Notice(`Sage: ${err instanceof Error ? err.message : String(err)}`);
        return;
    } finally {
        window.clearInterval(spinner);
        notice.hide();
    }
    if (result.fallbackModel) {
        new Notice(`Sage: ${model} declined this request. Answered by ${result.fallbackModel} instead.`);
    }

    const fallbackTitle = Math.random().toString(36).slice(2, 10);
    const title = sanitizeFilename(result.title, fallbackTitle);
    const normalizedFolder = folder ? normalizePath(folder) : "";
    const path = normalizePath(normalizedFolder ? `${normalizedFolder}/${title}.md` : `${title}.md`);

    try {
        if (normalizedFolder && !app.vault.getAbstractFileByPath(normalizedFolder)) {
            await app.vault.createFolder(normalizedFolder);
        }

        if (app.vault.getAbstractFileByPath(path)) {
            new Notice(`Sage: using existing note "${title}".`);
        } else {
            const noteBody = `${quoteCallout(selection)}\n\n${result.body}`;
            const created = await app.vault.create(path, noteBody);
            if (sourceFile) {
                await app.fileManager.processFrontMatter(created, (frontmatter: Record<string, unknown>) => {
                    frontmatter.source = `[[${app.metadataCache.fileToLinktext(sourceFile, path)}]]`;
                });
            }
            new Notice(`Sage: created note "${title}".`);
        }
    } catch (err) {
        stopTracking();
        new Notice(`Sage: ${err instanceof Error ? err.message : String(err)}`);
        return;
    }

    const range = stopTracking();
    if (linkStyle === "none") return;
    if (!range) {
        new Notice("Sage: the note is no longer open, so no link was added.");
        return;
    }
    const start = editor.offsetToPos(range.from);
    const end = editor.offsetToPos(range.to);
    if (editor.getRange(start, end) !== selection) {
        new Notice("Sage: the selected text changed, so no link was added.");
        return;
    }
    const linkTarget = normalizedFolder ? `${normalizedFolder}/${title}` : title;
    const linked =
        linkStyle === "selection"
            ? wrapWikilink(selection, linkTarget)
            : `${selection} [[${linkTarget}|${linkStyle === "icon" ? "🌱" : title}]]`;
    editor.replaceRange(linked, start, end);
}
