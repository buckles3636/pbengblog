import type { Article, Block } from "../../shared/content";

const text = (id: string, value: string): Block => ({
  id,
  type: "paragraph",
  content: [{ type: "text", text: value, styles: {} }],
});

const heading = (id: string, value: string): Block => ({
  id,
  type: "heading",
  props: { level: 2 },
  content: [{ type: "text", text: value, styles: {} }],
});

/** A small valid article for tests, independent of the demo content. */
export const article: Article = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "test-article",
  title: "Test article",
  summary: "An article used by the tests.",
  category: "Test",
  tags: [{ id: "10000000-0000-4000-8000-000000000001", name: "Electronics" }],
  cover: "",
  version: 1,
  updatedAt: "2026-09-01T00:00:00.000Z",
  blocks: [
    text("intro", "An opening paragraph."),
    heading("design", "Design"),
    text("design-text", "What it should do."),
    heading("math", "Math"),
    { id: "formula", type: "mathBlock", content: "\\tau = F r" },
    heading("next", "Next"),
    text("next-text", "What comes after."),
  ],
};
