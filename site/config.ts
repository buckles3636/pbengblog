import type { SiteConfig } from "../shared/site";

export const site: SiteConfig = {
  name: "Engineering Notebook",
  id: "eng",
  description: "Build logs from a small workshop.",
  author: "Your Name",
  url: "https://example.com",
  wordmark: ["Engineering", "Notebook"],
  themeColor: { light: "#ffffff", dark: "#1a1b1d" },
  nav: [
    { label: "Projects", href: "/#projects" },
    { label: "Index", href: "/?view=index#projects" },
    { label: "About", href: "/about" },
    { label: "Source", href: "https://github.com/buckles3636/pbengblog" },
  ],
  footer: [{ label: "Source", href: "https://github.com/buckles3636/pbengblog" }],
  home: {
    eyebrow: "Electronics, mechanisms and test equipment",
    title: "Engineering Notebook",
    intro:
      "Build logs from a small workshop: what I tried, what I measured, and what I would change.",
    mark: "what I measured",
  },
  pages: ["about", "contact"],
  order: [],
  cards: "photo",
  plain: true,
  fieldCanvas: false,
};
