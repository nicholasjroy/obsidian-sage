# Sage

Select a term or passage and Sage uses the Anthropic API to generate a linked concept note in your vault. Useful for explaining technical research papers, or for going down a learning rabbit hole.

## Requirements

- Obsidian 1.13.2 or later
- An Anthropic API key
- A markdown note in your vault

## Setup

Open **Settings → Sage** and paste your Anthropic API key.

> **Note:** When you explain a selection, Sage sends the selected text and up to 1000 characters (configurable) of context on each side to the Anthropic API.

> **Note:** Your API key is kept in Obsidian's secret storage, not in Sage's settings. How well it is protected depends on Obsidian and your device.

## Usage

1. Select a word, phrase, or passage in a note.
2. Run **Sage: Explain selection** from the command palette, or right-click the selection and choose **Explain selection**.
3. Sage writes a concept note to your concepts folder and links your selection to it.

If a concept note with the same title already exists, Sage links to it instead of creating a duplicate.

## Settings

- **Concepts folder**: where concept notes are created (vault root if blank).
- **Selection style**: how the original selection looks after linking (plain, highlighted, or a wikilink).
- **Concept alias**: display the link as "🌿" or the concept's title.
- **Context before** and **Context after**: maximum number of characters to include on each side of the selection.
- **Model**: which Anthropic model to use. If a model declines a request, an earlier model may answer at its own price. Fable models and Opus 5.6 need 30-day data retention, the Anthropic default.
- **Effort**: how much the model thinks before answering. Lower is faster and cheaper. Claude Haiku 4.5 ignores this.
- **Max tokens**: upper bound on the model's output, including any thinking.
- **Prompt**: instructions for how explanations are written.
- **API key**: your Anthropic API key, stored in Obsidian's secret storage.
- **Reset all settings**: restore every setting to its default, except the API key.

## License

Released under the MIT License.
