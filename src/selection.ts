import { StateEffect, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Editor, EditorPosition, editorInfoField } from "obsidian";

export function expandEditorSelectionToWords(editor: Editor): void {
    const from = editor.getCursor("from");
    const to = editor.getCursor("to");
    // Finds word boundaries in any language, including those written without spaces.
    const words = new Intl.Segmenter(undefined, { granularity: "word" });
    const first = words.segment(editor.getLine(from.line)).containing(from.ch);
    const last = words.segment(editor.getLine(to.line)).containing(to.ch - 1);

    editor.setSelection(
        { line: from.line, ch: first?.isWordLike ? first.index : from.ch },
        { line: to.line, ch: last?.isWordLike ? last.index + last.segment.length : to.ch },
    );
}

export function getContextAround(
    editor: Editor,
    from: EditorPosition,
    to: EditorPosition,
    maxBefore: number,
    maxAfter: number,
): { leading: string; trailing: string } {
    const doc = editor.getValue();
    const fromOffset = editor.posToOffset(from);
    const toOffset = editor.posToOffset(to);
    return {
        leading: doc.slice(Math.max(0, fromOffset - maxBefore), fromOffset),
        trailing: doc.slice(toOffset, toOffset + maxAfter),
    };
}

export interface Offsets {
    from: number;
    to: number;
}

const track = StateEffect.define<{ id: number; range: Offsets }>();
const untrack = StateEffect.define<number>();
let nextId = 0;

// Ranges waiting for a link, moved along with every edit to the note.
export const selectionTracker = StateField.define<Map<number, Offsets>>({
    create: () => new Map(),
    update(ranges, tr) {
        if (!ranges.size && !tr.effects.length) return ranges;
        const next = new Map<number, Offsets>();
        for (const [id, { from, to }] of ranges) {
            next.set(id, { from: tr.changes.mapPos(from, 1), to: tr.changes.mapPos(to, -1) });
        }
        for (const effect of tr.effects) {
            if (effect.is(track)) next.set(effect.value.id, effect.value.range);
            if (effect.is(untrack)) next.delete(effect.value);
        }
        return next;
    },
});

// The result stops tracking and returns where the text is now, or null if the note is no longer open.
export function trackSelection(editor: Editor, from: EditorPosition, to: EditorPosition): () => Offsets | null {
    // @ts-expect-error, not typed
    const view = editor.cm as EditorView;
    const id = nextId++;
    const file = view.state.field(editorInfoField, false)?.file;
    view.dispatch({ effects: track.of({ id, range: { from: editor.posToOffset(from), to: editor.posToOffset(to) } }) });
    return () => {
        const range = view.state.field(selectionTracker, false)?.get(id);
        view.dispatch({ effects: untrack.of(id) });
        const open = view.dom.isConnected && view.state.field(editorInfoField, false)?.file === file;
        // A reload drops the range. An empty one makes the caller report changed text.
        return open ? (range ?? { from: 0, to: 0 }) : null;
    };
}
