"use client";
import { useState } from "react";
import type { Tag } from "../../../shared/content";
import type { ProjectIdea } from "../../../shared/ideas";
import { tagStyle } from "../../../shared/tag-colors";

/** The saved ideas, filtered by state and tag. */
export default function IdeaList({
  ideas,
  tags,
  editing,
  busy,
  loading,
  onReload,
  onToggle,
  onEdit,
  onRemove,
}: {
  ideas: ProjectIdea[];
  tags: Tag[];
  /** The idea open in the form; it cannot be completed or deleted meanwhile. */
  editing?: string;
  busy: boolean;
  loading: boolean;
  onReload: () => void;
  onToggle: (idea: ProjectIdea) => void;
  onEdit: (idea: ProjectIdea) => void;
  onRemove: (idea: ProjectIdea) => void;
}) {
  const [state, setState] = useState("open");
  const [tagId, setTagId] = useState("");
  const shown = ideas.filter(
    (idea) =>
      (state === "all" || idea.done === (state === "done")) &&
      (!tagId || idea.tags.some((tag) => tag.id === tagId)),
  );
  return (
    <section className="ideas-list-panel" aria-label="Project ideas list">
      <div className="idea-filters">
        <label>
          Show
          <select value={state} onChange={(e) => setState(e.target.value)}>
            <option value="open">To do</option>
            <option value="done">Done</option>
            <option value="all">All ideas</option>
          </select>
        </label>
        <label>
          Filter ideas by tag
          <select value={tagId} onChange={(e) => setTagId(e.target.value)}>
            <option value="">All tags</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy || loading} onClick={onReload}>
          Reload list
        </button>
      </div>
      <p className="status">
        {loading ? "Loading ideas…" : `${shown.length} ${shown.length === 1 ? "idea" : "ideas"}`}
      </p>
      {!loading && !shown.length && (
        <p className="ideas-empty">
          {ideas.length
            ? "No ideas match these filters."
            : "Start with a title. Add tags and details whenever you like."}
        </p>
      )}
      <ul className="ideas-list">
        {shown.map((idea) => (
          <li key={idea.id} className={idea.done ? "idea-done" : ""}>
            <input
              type="checkbox"
              checked={idea.done}
              aria-label={`Mark ${idea.title} ${idea.done ? "to do" : "done"}`}
              disabled={busy || editing === idea.id}
              onChange={() => onToggle(idea)}
            />
            <div className="idea-content">
              <h2>{idea.title}</h2>
              <div className="card-tags">
                {idea.tags.map((tag) => (
                  <span key={tag.id} style={tagStyle(tag)}>
                    {tag.name}
                  </span>
                ))}
              </div>
              {idea.details && (
                <details>
                  <summary>Details</summary>
                  <p>{idea.details}</p>
                </details>
              )}
              <div className="idea-actions">
                <button disabled={busy} onClick={() => onEdit(idea)}>
                  Edit
                </button>
                <button disabled={busy || editing === idea.id} onClick={() => onRemove(idea)}>
                  Delete
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
