import "../../../site/fonts";
import "katex/dist/katex.min.css";
import "../../../shared/common.css";
import "../../../shared/article.css";
import "./site.css";
import "../../../site/theme.css";
import type { Metadata, Viewport } from "next";
import { site } from "../../../site/config";
import { isExternal } from "../../../shared/site";
import { SITE_THEME_KEY, themeScript } from "../../../shared/theme";
import ThemeToggle from "../../../shared/ThemeToggle";
import SiteSearch from "../components/SiteSearch";
import { liveLinks } from "../content";

export const metadata: Metadata = {
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.description,
  metadataBase: new URL(site.url),
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml", sizes: "any" } },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: site.themeColor.light },
    { media: "(prefers-color-scheme: dark)", color: site.themeColor.dark },
  ],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const [wordmark, quiet] = site.wordmark;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript(SITE_THEME_KEY) }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="wrap header-row">
            <a className="brand" href="/">
              <span className="brand-mark" aria-hidden="true">
                {site.id.toUpperCase()}
              </span>
              <span className="brand-name">
                {wordmark} {quiet && <span>{quiet}</span>}
              </span>
            </a>
            <nav className="main-nav" aria-label="Main">
              {liveLinks(site.nav).map((link) => (
                <a
                  key={link.href}
                  className={isExternal(link.href) ? "ext" : undefined}
                  href={link.href}
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="controls">
              <SiteSearch />
              <ThemeToggle storageKey={SITE_THEME_KEY} />
            </div>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="wrap footer-row">
            <span>
              © {new Date().getFullYear()} {site.author}
            </span>
            <nav aria-label="Footer">
              {liveLinks(site.footer).map((link) => (
                <a key={link.href} href={link.href}>
                  {link.label}
                </a>
              ))}
            </nav>
            <span>
              Built with <a href="https://github.com/buckles3636/pbengblog">PBEngBlog</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
