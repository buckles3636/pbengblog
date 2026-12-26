/** Everything a site can configure. The values live in site/config.ts. */
export type SiteLink = { label: string; href: string };
export type SiteConfig = {
  name: string;
  /** Short lowercase id: prefixes browser storage keys and project codes. */
  id: string;
  description: string;
  author: string;
  url: string;
  /** Header name. The second part is drawn quieter. */
  wordmark: [string, string?];
  themeColor: { light: string; dark: string };
  nav: SiteLink[];
  footer: SiteLink[];
  /** `mark` is a phrase of the intro to highlight. */
  home: { eyebrow: string; title: string; intro: string; mark?: string };
  /** Articles shown as plain pages rather than projects. */
  pages: string[];
  /** Fixed project order by slug. Projects not listed come first, newest first. */
  order: string[];
  /** photo: cover image, ASCII when there is none. cycle: both in turn. ascii: ASCII only. */
  cards: "photo" | "cycle" | "ascii";
  /** The interactive field drawing beside the homepage intro. */
  fieldCanvas: boolean;
  /** Plain numbers and dates, and no scramble or pixel effects. */
  plain?: boolean;
  /** Send Project ideas to another app instead of the built-in page. */
  ideasUrl?: string;
};

export const isExternal = (href: string) => /^https?:/.test(href);
