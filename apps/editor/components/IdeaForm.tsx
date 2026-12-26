"use client";
import type { FormEvent } from "react";
import type { IdeaInput } from "../../../shared/ideas";
import TagPicker from "./TagPicker";

/** Adds an idea, or changes the one being edited. */
export default function IdeaForm({
  draft,
  editing,
  dirty,
  busy,
  error,
  notice,
  onChange,
  onSave,
  onCancel,
}: {
  draft: IdeaInput;
  editing: boolean;
  dirty: boolean;
  busy: boolean;
  error: string;
  notice: string;
  onChange: (patch: Partial<IdeaInput>) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy) onSave();
  }
  return (
    <form id="idea-form" className="idea-form" onSubmit={submit}>
      <h2>{editing ? "Edit idea" : "New idea"}</h2>
      <fieldset disabled={busy} className="idea-fields">
        <label htmlFor="idea-title">
          Project title
          <input
            id="idea-title"
            required
            maxLength={200}
            value={draft.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder="What would you like to build?"
          />
        </label>
        <label>
          Details (optional)
          <textarea
            rows={4}
            maxLength={20000}
            value={draft.details}
            onChange={(e) => onChange({ details: e.target.value })}
            placeholder="A few notes, links, or the next step…"
          />
        </label>
        <TagPicker selected={draft.tags} onChange={(tags) => onChange({ tags })} disabled={busy} />
        <div className="idea-actions">
          <button type="submit" className="primary" disabled={!draft.title.trim() || busy}>
            {busy ? "Saving…" : editing ? "Save idea" : "Add idea"}
          </button>
          {(editing || dirty) && (
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </fieldset>
      {error && (
        <p className="error" role="alert">
          {error}{" "}
          <a href="/login" target="_blank" rel="noopener noreferrer">
            Sign in
          </a>
        </p>
      )}
      <p className="status" role="status">
        {notice || (dirty ? "Unsaved changes · use the save button below your tags." : "")}
      </p>
    </form>
  );
}
