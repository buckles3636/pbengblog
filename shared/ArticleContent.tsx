import { Fragment, type ReactNode } from "react";
import katex from "katex";
import {
  figureNumbers,
  inlineText,
  isLocalVideo,
  safeUrl,
  type Block,
  type Inline,
} from "./content";

type ImageSource = { src?: string; srcSet?: string; width?: number; height?: number };
type Context = {
  figures: Map<string, number>;
  /** Adds sizes and responsive variants to a local image, where the app has them. */
  image: (url: string | undefined) => ImageSource;
};

function Equation({ source, display = false }: { source: string; display?: boolean }) {
  const html = katex.renderToString(source, {
    displayMode: display,
    throwOnError: false,
    trust: false,
    strict: "warn",
    output: "htmlAndMathml",
  });
  return (
    <span
      className={display ? "equation" : "inline-equation"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Styled({ part }: { part: Exclude<Inline, string> }) {
  let node: ReactNode = part.text ?? "";
  if (part.styles?.code) node = <code>{node}</code>;
  if (part.styles?.bold) node = <strong>{node}</strong>;
  if (part.styles?.italic) node = <em>{node}</em>;
  if (part.styles?.underline) node = <u>{node}</u>;
  if (part.styles?.strike) node = <s>{node}</s>;
  if (part.styles?.backgroundColor) node = <mark>{node}</mark>;
  return node;
}

function Rich({ content }: { content?: Inline[] | string }): ReactNode {
  if (typeof content === "string") return content;
  return content?.map((part, i) => {
    if (typeof part === "string") return <Fragment key={i}>{part}</Fragment>;
    if (part.type === "math") return <Equation key={i} source={inlineText(part.content)} />;
    if (part.type !== "link") return <Styled key={i} part={part} />;
    const href = safeUrl(part.href);
    return (
      <a key={i} href={href} rel={href && /^https?:/.test(href) ? "noreferrer" : undefined}>
        <Rich content={part.content} />
      </a>
    );
  });
}

/** Rich text of a block; tables carry something else in the same field. */
const richText = ({ content }: Block) =>
  Array.isArray(content) || typeof content === "string" ? content : undefined;

function Figure({
  number,
  caption,
  children,
}: {
  number: number;
  caption: string;
  children: ReactNode;
}) {
  return (
    <figure className="figure" id={`fig-${number}`}>
      {children}
      <figcaption>
        <span className="fig-no">Fig. {String(number).padStart(2, "0")}</span>
        {caption && <span>{caption}</span>}
      </figcaption>
    </figure>
  );
}

function ImageFigure({ block, context }: { block: Block; context: Context }) {
  const url = safeUrl(block.props?.url, true);
  const caption = String(block.props?.caption ?? "").trim();
  const number = context.figures.get(block.id) ?? 0;
  return (
    <Figure number={number} caption={caption}>
      <a href={url} className="figure-media" aria-label={`Open figure ${number} at full size`}>
        <img
          {...context.image(url)}
          sizes="(max-width: 760px) 100vw, 720px"
          alt={caption || String(block.props?.name || `Figure ${number}`)}
          loading="lazy"
          decoding="async"
        />
      </a>
    </Figure>
  );
}

function VideoFigure({ block, context, url }: { block: Block; context: Context; url: string }) {
  const caption = String(block.props?.caption ?? "").trim();
  const number = context.figures.get(block.id) ?? 0;
  return (
    <Figure number={number} caption={caption}>
      <div className="figure-media">
        <video
          src={url}
          controls
          playsInline
          preload="metadata"
          aria-label={caption || String(block.props?.name || `Video, figure ${number}`)}
        />
      </div>
    </Figure>
  );
}

const ATTACHMENTS: Record<string, string> = { video: "Video", audio: "Audio", file: "File" };

function Attachment({ block }: { block: Block }) {
  const href = safeUrl(block.props?.url);
  return (
    <p className="attachment">
      <span className="attachment-kind">{ATTACHMENTS[block.type]}</span>
      <a href={href} rel="noreferrer">
        {String(block.props?.caption || block.props?.name || href || "Attachment")} ↗
      </a>
    </p>
  );
}

function Table({ content }: { content: Block["content"] }) {
  const rows =
    content && typeof content !== "string" && !Array.isArray(content) ? content.rows : [];
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Table">
      <table>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.cells.map((cell, j) => (
                <td key={j}>
                  <Rich content={Array.isArray(cell) ? cell : cell.content} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SingleBlock({ block, context }: { block: Block; context: Context }): ReactNode {
  const props = block.props ?? {};
  const rich = <Rich content={richText(block)} />;
  switch (block.type) {
    case "heading": {
      const Tag = `h${Math.min(4, Math.max(2, Number(props.level ?? 2)))}` as "h2" | "h3" | "h4";
      return (
        <Tag id={block.id}>
          <a className="anchor" href={`#${block.id}`} aria-hidden="true" tabIndex={-1}>
            #
          </a>
          {rich}
        </Tag>
      );
    }
    case "paragraph":
      return inlineText(block.content).trim() ? <p>{rich}</p> : null;
    case "image":
      return <ImageFigure block={block} context={context} />;
    case "mathBlock":
      return (
        <div className="math-block">
          <Equation source={inlineText(block.content)} display />
        </div>
      );
    case "codeBlock":
      return (
        <div className="code-block">
          {props.language ? <span className="code-lang">{String(props.language)}</span> : null}
          <pre>
            <code>{inlineText(block.content)}</code>
          </pre>
        </div>
      );
    case "checkListItem":
      return (
        <p className="check-item">
          <span aria-hidden="true">{props.checked ? "[x]" : "[ ]"}</span>{" "}
          <span className="sr-only">{props.checked ? "Done: " : "To do: "}</span>
          {rich}
        </p>
      );
    case "quote":
      return <blockquote>{rich}</blockquote>;
    case "divider":
      return <hr />;
    case "table":
      return <Table content={block.content} />;
    case "video":
      if (isLocalVideo(props.url))
        return <VideoFigure block={block} context={context} url={props.url} />;
      return <Attachment block={block} />; // Videos hosted elsewhere stay links.
    case "file":
    case "audio":
      return <Attachment block={block} />;
    default:
      return <p>{rich}</p>;
  }
}

function List({ items, context }: { items: Block[]; context: Context }) {
  const entries = items.map((item) => (
    <li key={item.id}>
      <Rich content={richText(item)} />
      <Blocks blocks={item.children ?? []} context={context} />
    </li>
  ));
  return items[0].type === "bulletListItem" ? (
    <ul>{entries}</ul>
  ) : (
    <ol start={Number(items[0].props?.start ?? 1)}>{entries}</ol>
  );
}

const isListItem = (block: Block) => /^(bullet|numbered)ListItem$/.test(block.type);
/** Neighbouring list items of one kind belong to one list. */
function group(blocks: Block[]): Block[][] {
  const groups: Block[][] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (last && isListItem(block) && last[0].type === block.type) last.push(block);
    else groups.push([block]);
  }
  return groups;
}

function Blocks({ blocks, context }: { blocks: Block[]; context: Context }): ReactNode {
  return group(blocks).map((items) => {
    const [block] = items;
    if (isListItem(block)) return <List key={block.id} items={items} context={context} />;
    return (
      <Fragment key={block.id}>
        <SingleBlock block={block} context={context} />
        {block.children?.length ? (
          <div className="block-children">
            <Blocks blocks={block.children} context={context} />
          </div>
        ) : null}
      </Fragment>
    );
  });
}

/** Renders an article's blocks. The website and the editor preview share it. */
export default function ArticleContent({
  blocks,
  image = (url) => ({ src: url }),
}: {
  blocks: Block[];
  image?: Context["image"];
}) {
  return <Blocks blocks={blocks} context={{ figures: figureNumbers(blocks), image }} />;
}
