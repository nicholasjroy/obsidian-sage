import { Editor, Notice } from "obsidian";
import type { LinkStyle } from "./settings";
import type { Offsets } from "./selection";

function wrapLines(text: string, fn: (content: string) => string): string {
    return text
        .split("\n")
        .map((line) => {
            const match = line.match(/^(\s*)(.*?)(\s*)$/);
            if (!match || !match[2]) return line;
            return `${match[1]}${fn(match[2])}${match[3]}`;
        })
        .join("\n");
}

function wrapWikilink(text: string, target: string): string {
    return wrapLines(text, (s) => `[[${target}|${s}]]`);
}

export function insertLink(
    editor: Editor,
    range: Offsets | null,
    selection: string,
    linkStyle: LinkStyle,
    folder: string,
    title: string,
): void {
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
    const linkTarget = folder ? `${folder}/${title}` : title;
    const linked =
        linkStyle === "selection"
            ? wrapWikilink(selection, linkTarget)
            : `${selection} [[${linkTarget}|${linkStyle === "icon" ? "🌱" : title}]]`;
    editor.replaceRange(linked, start, end);
}
