"use client";
import {
  articleStatus,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
  type Post,
  type ProjectStatus,
} from "../../../shared/content";
import CoverImage from "./CoverImage";
import TagPicker from "./TagPicker";

/** Everything about an article except its body. */
export default function ArticleFields({
  post,
  busy,
  uploading,
  onUploading,
  onChange,
}: {
  post: Post;
  busy: boolean;
  uploading: boolean;
  onUploading: (value: boolean) => void;
  onChange: (patch: Partial<Post>) => void;
}) {
  return (
    <>
      <div className="article-intro">
        <label className="wide">
          Article title
          <input value={post.title} onChange={(e) => onChange({ title: e.target.value })} />
        </label>
        <label className="wide">
          Short description
          <textarea value={post.summary} onChange={(e) => onChange({ summary: e.target.value })} />
        </label>
      </div>
      <label className="status-field">
        Status
        <select
          value={articleStatus(post)}
          onChange={(e) => onChange({ status: e.target.value as ProjectStatus })}
        >
          {PROJECT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {PROJECT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <CoverImage
        key={post.id}
        value={post.cover}
        disabled={busy}
        onUploading={onUploading}
        onChange={(cover) => onChange({ cover })}
      />
      <details className="article-settings">
        <summary>
          <span>Article details</span>
        </summary>
        <div className="editor-meta">
          <label>
            URL slug
            <input value={post.slug} onChange={(e) => onChange({ slug: e.target.value })} />
          </label>
          <label>
            Category
            <input value={post.category} onChange={(e) => onChange({ category: e.target.value })} />
          </label>
          <label className="wide">
            Entry date
            <input
              value={post.entryDate ?? ""}
              placeholder="YYYY, YYYY-MM, or YYYY-MM-DD"
              aria-label="Entry date"
              onChange={(e) => onChange({ entryDate: e.target.value })}
            />
          </label>
        </div>
        <TagPicker
          key={post.id}
          selected={post.tags ?? []}
          onChange={(tags) => onChange({ tags })}
          disabled={busy || uploading}
        />
      </details>
    </>
  );
}
