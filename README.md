# PBEngBlog

A self-hosted blog for engineering projects: a block editor you run yourself, and a static website it publishes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.webp">
  <img src="docs/images/hero-light.webp" alt="Home page with project cards, and an article on a phone">
</picture>

## Start

Click **Use this template** and clone your repository. You need Node.js 24+ and Docker with Compose.

```sh
npm install
npm run setup   # random secrets, database, demo articles; safe to repeat
npm run dev     # editor and website
```

Setup prints the editor's address and where the password is. The website is on http://127.0.0.1:3012.

## What it does

**Write.** Type `/` for headings, lists, tables, code and LaTeX equations. Paste images. Drafts save themselves.

![Typing a sentence, adding an equation from the slash menu and pasting a picture](docs/images/write.webp)

|                                                                                               |                                                                                   |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Publish.** One button builds the website and puts it online.                                | **Search.** `/` or Ctrl/Cmd-K searches every article.                             |
| ![Publishing an article and following its progress](docs/images/publish.webp)                 | ![Searching for a word and opening a result](docs/images/search.webp)             |
| **Filter.** By tag, status or text, as a gallery or an index.                                 | **Light and dark.** Follows the system until you choose.                          |
| ![Filtering projects by tag and switching between gallery and index](docs/images/filter.webp) | ![Switching the website between its light and dark theme](docs/images/theme.webp) |

**Keep track.** Tags, revision history and a private list of project ideas.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.webp">
  <img src="docs/images/editor-light.webp" alt="The editor with its article library and an open article">
</picture>

## Make it yours

The page is plain ink on paper, and one highlighter shows what matters right now. Change its colour and the rest follows, in both themes and in the editor.

| Change                                                | Where                                           |
| ----------------------------------------------------- | ----------------------------------------------- |
| Name, links, intro and its highlighted words (`mark`) | `site/config.ts`                                |
| Highlighter: `--brand`. Fonts, corners, widths, greys | top of `site/theme.css`                         |
| Font files                                            | `site/fonts.ts`                                 |
| Icon, images                                          | `site/public/`                                  |
| Demo articles                                         | `site/content/`                                 |
| ASCII scenes for projects without a photo             | `site/art/`, see [ASCII art](docs/ASCII-ART.md) |

## Put it online

The website is static files. The editor and its database stay on your computer or server, so the site stays up when they are off.

| Host                | Guide                                                |
| ------------------- | ---------------------------------------------------- |
| Vercel              | [Vercel](docs/VERCEL.md)                             |
| Your own web server | [Release to a directory](docs/OPERATIONS.md#release) |

## More

- [Operations](docs/OPERATIONS.md): servers, publishing, backup and restore, updates, tests
- [Architecture](docs/ARCHITECTURE.md): parts, data, security

OpenAI Codex and Claude Code wrote the code; humans made the architectural and design decisions.

[MIT license](LICENSE) for the application. Dependencies keep theirs; BlockNote and its math package are MPL-2.0. Your articles and media are yours.
