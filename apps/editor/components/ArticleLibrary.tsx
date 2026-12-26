"use client";
import { useState } from "react";
import type { Post } from "../../../shared/content";

function publicationState({ published, version, entryDate }: Post) {
  const state = !published
    ? "Draft"
    : version > published.version
      ? "Unpublished changes"
      : "Saved";
  return entryDate ? `${state} · ${entryDate}` : state;
}

function matches(post: Post, query: string, tagId: string) {
  const tags = post.tags ?? [];
  const text = [post.title, post.summary, ...tags.map((tag) => tag.name)].join(" ");
  return (
    (!tagId || tags.some((tag) => tag.id === tagId)) && text.toLocaleLowerCase().includes(query)
  );
}

/** The sidebar: every article, with search and a tag filter. */
export default function ArticleLibrary({
  posts,
  selected,
  disabled,
  onSelect,
  onCreate,
}: {
  posts: Post[];
  selected?: string;
  disabled: boolean;
  onSelect: (post: Post) => void;
  onCreate: () => void;
}) {
  const [search, setSearch] = useState("");
  const [tagId, setTagId] = useState("");
  const shown = posts.filter((post) => matches(post, search.trim().toLocaleLowerCase(), tagId));
  const tags = [...new Map(posts.flatMap((p) => p.tags ?? []).map((t) => [t.id, t])).values()];
  return (
    <aside className="post-list" aria-label="Article library">
      <div className="library-heading">
        <h2>Library</h2>
        <span>{posts.length}</span>
      </div>
      <div className="sidebar-tools">
        <button className="primary" onClick={onCreate} disabled={disabled}>
          ＋ New article
        </button>
        <label className="article-search">
          Search articles
          <input
            type="search"
            placeholder="Search articles…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          Tags
          <select
            aria-label="Filter by tag"
            value={tagId}
            onChange={(event) => setTagId(event.target.value)}
          >
            <option value="">All tags</option>
            {tags
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <p className="article-count">
        {shown.length} {shown.length === 1 ? "article" : "articles"}
      </p>
      <div className="article-list">
        {shown.map((post) => (
          <button
            key={post.id}
            className={selected === post.id ? "selected" : ""}
            aria-pressed={selected === post.id}
            onClick={() => onSelect(post)}
            disabled={disabled}
          >
            {post.title}
            <small>{publicationState(post)}</small>
          </button>
        ))}
        {!shown.length && (
          <div className="sidebar-empty">
            <p>No articles match your search.</p>
            <button
              onClick={() => {
                setSearch("");
                setTagId("");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
