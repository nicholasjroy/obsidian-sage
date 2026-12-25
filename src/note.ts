import { App, Notice, TFile, normalizePath } from "obsidian";

export function quoteCallout(text: string, title = "Original selection"): string {
    const body = text.split("\n").map((line) => `> ${line}`).join("\n");
    return `> [!quote] ${title}\n${body}`;
}

const RESERVED_WINDOWS_NAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

export function sanitizeFilename(name: string, fallback: string): string {
    const cleaned = name
        // eslint-disable-next-line no-control-regex -- stripping control characters is intentional for filenames
        .replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, "")
        .replace(/^[.\s]+|[.\s]+$/g, "")
        .slice(0, 80)
        .trim();
    if (!cleaned || RESERVED_WINDOWS_NAMES.test(cleaned)) return fallback;
    return cleaned;
}

// Keeps an existing note with the same title.
export async function createConceptNote(
    app: App,
    folder: string,
    title: string,
    content: string,
    sourceFile: TFile | null,
): Promise<void> {
    const path = normalizePath(folder ? `${folder}/${title}.md` : `${title}.md`);
    if (folder && !app.vault.getAbstractFileByPath(folder)) {
        await app.vault.createFolder(folder);
    }

    if (app.vault.getAbstractFileByPath(path)) {
        new Notice(`Sage: using existing note "${title}".`);
    } else {
        const created = await app.vault.create(path, content);
        if (sourceFile) {
            await app.fileManager.processFrontMatter(created, (frontmatter: Record<string, unknown>) => {
                frontmatter.source = `[[${app.metadataCache.fileToLinktext(sourceFile, path)}]]`;
            });
        }
        new Notice(`Sage: created note "${title}".`);
    }
}
