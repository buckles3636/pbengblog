// Reads the page list of a nextjs-notion-starter-kit website from its homepage.
import { plain, unwrap } from "./convert";

export type SourcePage = {
  id: string;
  title: string;
  /** Null when the homepage does not link to the page. */
  slug: string | null;
  public: boolean;
  summary: string;
  category: string;
  tags: string[];
  sourcePublished: unknown;
  sourceCreated: unknown;
  sourceEdited: unknown;
};

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": " ",
};

const decode = (text: string) =>
  text.replace(/&(?:amp|quot|#x27|#39|lt|gt|nbsp);/g, (entity) => ENTITIES[entity]);

const bare = (id: string) => id.replace(/-/g, "");

export function readHomepage(html: string) {
  const data = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s,
  )?.[1];
  if (!data)
    throw new Error(
      "This importer expects a nextjs-notion-starter-kit homepage. Use a Notion export for other sites.",
    );
  const source = JSON.parse(data).props.pageProps;
  return { source, pages: inventory(html, source) };
}

function inventory(html: string, { pageId, recordMap }: any): SourcePage[] {
  const links = [...html.matchAll(/<a\b[^>]*href="(\/[^"?#]+)"[^>]*>(.*?)<\/a>/gs)]
    .map(([, href, label]) => ({
      slug: decode(href).slice(1),
      text: decode(label.replace(/<[^>]+>/g, "")),
    }))
    .filter((link) => !link.slug.includes("/"));
  const collections = Object.values(recordMap.collection ?? {}).map(unwrap);

  function property(page: any, name: string) {
    const collection = collections.find((c) => c.id === page.parent_id) ?? collections[0];
    const schema: [string, any][] = Object.entries(collection?.schema ?? {});
    const key = schema.find(([, field]) => field.name === name)?.[0];
    return key ? page.properties?.[key] : undefined;
  }

  return Object.values(recordMap.block ?? {})
    .map(unwrap)
    .filter((block) => block.type === "page" && plain(block.properties?.title))
    .filter((page) => bare(page.id) !== bare(pageId))
    .map((page) => {
      const title = plain(page.properties?.title);
      return {
        id: page.id,
        title,
        slug: links.find((link) => link.text.includes(title))?.slug ?? null,
        public: plain(property(page, "Public")) !== "No",
        summary: plain(property(page, "Description")),
        category: page.parent_table === "collection" ? "Projects" : "Pages",
        tags: plain(property(page, "Tags"))
          .split(",")
          .map((name) => name.trim())
          .filter(Boolean),
        sourcePublished: property(page, "Published"),
        sourceCreated: page.created_time,
        sourceEdited: page.last_edited_time,
      };
    });
}

/** Page ids without dashes, mapped to the slugs that links should use. */
export const routesOf = (pages: SourcePage[]) =>
  new Map(pages.map((page) => [bare(page.id), page.slug!]));
