"use client";
import { useEffect, useRef, useState } from "react";
import type { Tag } from "../../../shared/content";
import type { IdeaInput, ProjectIdea } from "../../../shared/ideas";
import { api, signOut } from "../lib/api";
import { useUnsavedWarning } from "../lib/use-unsaved-warning";
import IdeaForm from "./IdeaForm";
import IdeaList from "./IdeaList";
import SessionActions from "./SessionActions";

const empty: IdeaInput = { title: "", details: "", tags: [], done: false };

function inputOf({ title, details, tags, done }: IdeaInput): IdeaInput {
  return { title, details, tags, done };
}

export default function ProjectIdeas() {
  const [ideas, setIdeas] = useState<ProjectIdea[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<ProjectIdea | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // A new key makes the form's tag picker load its tags again.
  const [formKey, setFormKey] = useState(0);
  const leaving = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(inputOf(editing ?? empty));
  useUnsavedWarning(() => dirty && !leaving.current);

  async function load() {
    setLoading(true);
    try {
      const [items, allTags] = await Promise.all([api("/api/ideas"), api("/api/tags")]);
      setIdeas(items);
      setTags(allTags);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => void load(), []);

  /** Runs one change; shows its notice, or the server's error. */
  async function run(change: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      setNotice(await change());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function remember(saved: ProjectIdea) {
    setIdeas((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
    setTags((items) =>
      [...new Map([...items, ...saved.tags].map((tag) => [tag.id, tag])).values()].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );
  }
  const abandon = () => !dirty || window.confirm("Discard unsaved changes to this idea?");
  function reset() {
    setDraft(empty);
    setEditing(null);
  }
  function edit(idea: ProjectIdea) {
    if (!abandon()) return;
    setEditing(idea);
    setDraft(inputOf(idea));
    setNotice("");
    setError("");
    document.getElementById("idea-title")?.focus();
    document.getElementById("idea-form")?.scrollIntoView({ block: "start" });
  }
  const save = () =>
    run(async () => {
      remember(
        editing
          ? await api(`/api/ideas/${editing.id}`, "PUT", { ...draft, version: editing.version })
          : await api("/api/ideas", "POST", draft),
      );
      reset();
      return "Idea saved.";
    });
  const toggle = (idea: ProjectIdea) =>
    run(async () => {
      remember(await api(`/api/ideas/${idea.id}`, "PUT", { ...idea, done: !idea.done }));
      return idea.done ? "Idea reopened." : "Idea completed.";
    });
  async function remove(idea: ProjectIdea) {
    if (!window.confirm(`Delete “${idea.title}”? This cannot be undone.`)) return;
    await run(async () => {
      await api(`/api/ideas/${idea.id}`, "DELETE", { version: idea.version });
      setIdeas((items) => items.filter((item) => item.id !== idea.id));
      return "Idea deleted.";
    });
  }
  async function leave() {
    if (!abandon()) return;
    setBusy(true);
    leaving.current = true;
    await signOut().catch((e) => {
      leaving.current = false;
      setError(e.message);
      setBusy(false);
    });
  }

  return (
    <>
      <SessionActions>
        <button className="sign-out" disabled={busy} onClick={leave}>
          Sign out
        </button>
      </SessionActions>
      <nav className="workspace-tabs" aria-label="Workspace">
        <a href="/">Articles</a>
        <a href="/ideas" aria-current="page">
          Project ideas
        </a>
      </nav>
      <div className="workspace-heading">
        <div>
          <h1>Project ideas</h1>
          <p className="workspace-intro">
            A private list for things you want to build. These never appear on your public blog.
          </p>
        </div>
      </div>
      <div className="ideas-layout">
        <IdeaForm
          key={formKey}
          draft={draft}
          editing={!!editing}
          dirty={dirty}
          busy={busy}
          error={error}
          notice={notice}
          onChange={(patch) => setDraft((value) => ({ ...value, ...patch }))}
          onSave={save}
          onCancel={() => abandon() && reset()}
        />
        <IdeaList
          ideas={ideas}
          tags={tags}
          editing={editing?.id}
          busy={busy}
          loading={loading}
          onReload={async () => {
            if (!abandon()) return;
            reset();
            await load();
            setFormKey((key) => key + 1);
          }}
          onToggle={toggle}
          onEdit={edit}
          onRemove={remove}
        />
      </div>
    </>
  );
}
