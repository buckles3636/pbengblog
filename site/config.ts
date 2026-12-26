import type { SiteConfig } from "../shared/site";

export const site: SiteConfig = {
  name: "Engineering Notebook",
  id: "eng",
  description: "Projects, experiments, and engineering field notes.",
  author: "Your Name",
  url: "https://example.com",
  wordmark: ["Engineering", "Notebook"],
  themeColor: { light: "#ffffff", dark: "#191919" },
  nav: [
    { label: "Projects", href: "/#projects" },
    { label: "Index", href: "/?view=index#projects" },
    { label: "Source", href: "https://github.com/buckles3636/pbengblog" },
  ],
  footer: [{ label: "Source", href: "https://github.com/buckles3636/pbengblog" }],
  home: {
    eyebrow: "Electronics · Mechanisms · Test equipment",
    title: "Engineering Notebook",
    intro: "Projects, experiments, and engineering field notes.",
  },
  pages: ["about", "contact"],
  order: [],
  cards: "photo",
  fieldCanvas: false,
};
