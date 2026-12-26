import { eachBlock, inlineText, safeUrl, type Block } from "../../../shared/content";

const KINDS = ["Repository", "File", "Video", "Reference"] as const;
type Kind = (typeof KINDS)[number];
export type Resource = { href: string; label: string; kind: Kind };

const REFERENCE_HOSTS =
  /github|gitlab|thingiverse|cults3d|printables|ti\.com|st\.com|openbuilds|sendcutsend/;

function kindOf(url: string, host: string): Kind {
  if (host === "github.com" || host === "gitlab.com") return "Repository";
  if (/youtube|youtu\.be|vimeo/.test(host)) return "Video";
  if (/\.(pdf|zip|step|stp|stl|kicad|gbr)$/i.test(url)) return "File";
  return "Reference";
}

function labelOf(label: string, url: URL, host: string, kind: Kind) {
  const text = label.trim();
  if (text && !/^https?:\/\//.test(text)) return text;
  if (kind === "Video") return `${host} video`;
  const last = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "");
  return last && last.length < 60 ? `${host} / ${last}` : host;
}

/** Links worth listing beside an article: repositories, downloads, videos and part sources. */
export function resourcesOf(blocks: Block[]): Resource[] {
  const found = new Map<string, Resource>();
  const add = (href: unknown, label: string, known?: Kind) => {
    const url = safeUrl(href);
    if (!url || !/^https?:/.test(url) || found.has(url)) return;
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const kind = known ?? kindOf(url, host);
    if (kind === "Reference" && !REFERENCE_HOSTS.test(host)) return;
    found.set(url, { href: url, label: labelOf(label, parsed, host, kind).slice(0, 80), kind });
  };
  for (const { type, props, content } of eachBlock(blocks)) {
    if (type === "video" || type === "file")
      add(
        props?.url,
        String(props?.caption || props?.name || ""),
        type === "video" ? "Video" : "File",
      );
    if (Array.isArray(content))
      for (const part of content)
        if (typeof part !== "string" && part.type === "link")
          add(part.href, inlineText(part.content));
  }
  return [...found.values()].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}
