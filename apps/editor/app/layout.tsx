import "../../../site/fonts";
import "katex/dist/katex.min.css";
import "../../../shared/common.css";
import "../../../shared/article.css";
import "./base.css";
import "./editor.css";
import "./ideas.css";
import "../../../site/editor.css";
import type { Metadata } from "next";
import { site } from "../../../site/config";
import { EDITOR_THEME_KEY, themeScript } from "../../../shared/theme";
import ThemeToggle from "../../../shared/ThemeToggle";

export const metadata: Metadata = {
  title: `${site.name} · Editor`,
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const [wordmark, quiet] = site.wordmark;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript(EDITOR_THEME_KEY) }} />
      </head>
      <body className="editor-app">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <a className="brand" href="/">
            <span className="editor-brand-mark" aria-hidden="true">
              {site.id.toUpperCase()}
            </span>
            <span className="editor-brand-name">
              {wordmark} {quiet && <span>{quiet}</span>}
              <small>Editor</small>
            </span>
          </a>
          <div className="editor-header-actions">
            <div id="editor-session-actions" />
            <ThemeToggle storageKey={EDITOR_THEME_KEY} />
          </div>
        </header>
        <main id="main" className="shell">
          {children}
        </main>
      </body>
    </html>
  );
}
