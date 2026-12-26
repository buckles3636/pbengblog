export type Inline =
  | string
  | {
      type: string;
      text?: string;
      content?: Inline[] | string;
      href?: string;
      styles?: Record<string, boolean | string>;
    };
export type TableCell =
  Inline[] | { type: "tableCell"; content: Inline[]; props?: Record<string, unknown> };
export type Block = {
  id: string;
  type: string;
  props?: Record<string, unknown>;
  content?:
    | Inline[]
    | string
    | {
        type: "tableContent";
        rows: { cells: TableCell[] }[];
        columnWidths?: (number | undefined)[];
        headerRows?: number;
        headerCols?: number;
      };
  children?: Block[];
};

export type Tag = { id: string; name: string };
// Project status is its own field (posts.status). Older published snapshots and
// revisions carry it as a tag or the comingSoon flag; articleStatus() reads both.
export const PROJECT_STATUSES = ["progress", "writeup", "complete", "soon"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  progress: "In progress",
  writeup: "Writeup pending",
  complete: "Complete",
  soon: "Coming soon",
};

/** Tags that used to encode the status. */
export const isLegacyStatusTag = (name: string) => /finished|in progress|coming soon/i.test(name);

export function legacyStatus(tagNames: string[], comingSoon?: boolean): ProjectStatus {
  if (comingSoon) return "soon";
  const names = tagNames.map((n) => n.toLowerCase());
  if (names.some((n) => n.includes("in progress"))) return "progress";
  if (names.some((n) => n.includes("awaiting writeup"))) return "writeup";
  return "complete";
}

export function articleStatus(a: {
  status?: unknown;
  tags?: { name: string }[];
  comingSoon?: boolean;
}): ProjectStatus {
  return (PROJECT_STATUSES as readonly unknown[]).includes(a.status)
    ? (a.status as ProjectStatus)
    : legacyStatus(
        (a.tags ?? []).map((t) => t.name),
        a.comingSoon,
      );
}

export type Article = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  tags?: Tag[];
  cover: string;
  blocks: Block[];
  version: number;
  updatedAt: string;
  entryDate?: string;
  status?: ProjectStatus;
  /** Only in older snapshots; use articleStatus(). */
  comingSoon?: boolean;
};

export type Post = Article & {
  published: Article | null;
  notionId?: string | null;
};

export function safeUrl(value: unknown, image = false): string | undefined {
  if (typeof value !== "string" || !value || /[\\\x00-\x20]/.test(value)) return undefined;
  if (/^\/(?!\/)/.test(value)) return value;
  if (value.startsWith("#") && !image) return value;
  try {
    const url = new URL(value);
    return (image ? ["https:", "http:"] : ["https:", "http:", "mailto:"]).includes(url.protocol)
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

/** Uploaded MP4 videos are served from the site's own /media/ folder. */
export function isLocalVideo(url: unknown): url is string {
  return typeof url === "string" && /^\/media\/[a-f0-9-]+\.mp4$/.test(url);
}

export function inlineText(content: Block["content"]): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (typeof part === "string" ? part : (part.text ?? inlineText(part.content))))
    .join("");
}

/** Every block in document order, children after their parent. */
export function* eachBlock(blocks: Block[]): Generator<Block> {
  for (const block of blocks) {
    yield block;
    yield* eachBlock(block.children ?? []);
  }
}

export function headings(blocks: Block[]) {
  return [...eachBlock(blocks)]
    .filter((b) => b.type === "heading")
    .map((b) => ({ id: b.id, title: inlineText(b.content), level: Number(b.props?.level ?? 2) }));
}

/** Plain text of an article, captions included. */
export function blockText(blocks: Block[]): string {
  return [...eachBlock(blocks)]
    .flatMap((b) => [inlineText(b.content), String(b.props?.caption ?? "")])
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Figure numbers by block ID. Images and uploaded videos count, in document order. */
export function figureNumbers(blocks: Block[]) {
  const figures = [...eachBlock(blocks)].filter(
    (b) => b.type === "image" || (b.type === "video" && isLocalVideo(b.props?.url)),
  );
  return new Map(figures.map((b, i) => [b.id, i + 1]));
}
