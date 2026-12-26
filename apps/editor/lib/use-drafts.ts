import { useEffect, useRef, useState } from "react";
import type { Post } from "../../../shared/content";
import type { Revision } from "../components/HistoryPanel";
import { api } from "./api";
import { useUnsavedWarning } from "./use-unsaved-warning";

const AUTOSAVE_MS = 5000;

/** The article library and the open draft, which saves itself while it has changes. */
export function useDrafts() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [post, setPost] = useState<Post | null>(null);
  const [status, setStatus] = useState("Loading…");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // A new key reloads the block editor, which reads its content only once.
  const [editorKey, setEditorKey] = useState(0);
  // Timers and requests outlive a render, so the newest draft lives in refs.
  const current = useRef<Post | null>(null);
  const dirty = useRef(false);
  const saving = useRef(false);
  const changes = useRef(0);

  function show(next: Post) {
    current.current = next;
    setPost(next);
  }

  /** Opens an article. False when the owner keeps the unsaved one. */
  function select(next: Post) {
    if (dirty.current && !window.confirm("Unsaved changes remain. Leave this draft?")) return false;
    dirty.current = false;
    show(next);
    setError("");
    setStatus(`Saved · revision ${next.version}`);
    setEditorKey((key) => key + 1);
    return true;
  }

  function change(patch: Partial<Post>) {
    if (!current.current) return;
    dirty.current = true;
    changes.current++;
    show({ ...current.current, ...patch });
    setStatus("Unsaved changes");
  }

  /** Saves the draft. Edits made during the request stay, and stay unsaved. */
  async function save() {
    const draft = current.current;
    if (!draft || saving.current) return false;
    const before = changes.current;
    saving.current = true;
    setBusy(true);
    try {
      const saved = await api<Post>(`/api/posts/${draft.id}`, "PUT", draft);
      if (current.current?.id === draft.id) {
        dirty.current = before !== changes.current;
        show(dirty.current ? { ...current.current, version: saved.version } : saved);
        setStatus(dirty.current ? "Unsaved changes" : `Saved · revision ${saved.version}`);
      }
      setPosts((items) => items.map((item) => (item.id === saved.id ? saved : item)));
      setError("");
      return true;
    } catch (e) {
      setError((e as Error).message);
      setStatus("Save failed — draft remains in this tab");
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  /** Saves if needed. True once nothing is unsaved. */
  async function settle() {
    if (dirty.current) await save();
    return !dirty.current;
  }

  async function create() {
    setBusy(true);
    try {
      const created = await api<Post>("/api/posts", "POST", {
        title: "Untitled project",
        slug: `project-${crypto.randomUUID().slice(0, 8)}`,
        summary: "",
        category: "Projects",
        cover: "",
        blocks: [],
        status: "progress",
      });
      setPosts((items) => [created, ...items]);
      return select(created);
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Saves an older revision as the newest one. */
  async function restore({ version, snapshot }: Revision) {
    const question = `Restore revision ${version} as a new draft? Existing revisions will be kept.`;
    if (!current.current || !window.confirm(question) || !(await settle())) return false;
    const { id, version: latest, published } = current.current;
    change({ ...snapshot, tags: snapshot.tags || [], id, version: latest, published });
    setEditorKey((key) => key + 1);
    return save();
  }

  /** Records which version of an article the website shows. */
  function markPublished(id: string, published: Post["published"]) {
    if (current.current?.id === id) show({ ...current.current, published });
    setPosts((items) => items.map((item) => (item.id === id ? { ...item, published } : item)));
  }

  useEffect(() => {
    api<Post[]>("/api/posts")
      .then((items) => {
        setPosts(items);
        if (items[0]) select(items[0]);
        else setStatus("No articles");
      })
      .catch((e) => {
        setError(e.message);
        setStatus("Unable to load posts");
      });
    const timer = setInterval(() => {
      if (dirty.current) void save();
    }, AUTOSAVE_MS);
    return () => clearInterval(timer);
  }, []);
  useUnsavedWarning(() => dirty.current);

  return {
    ...{ posts, post, current, status, error, busy, editorKey },
    ...{ setStatus, setError, setBusy },
    ...{ select, change, save, settle, create, restore, markPublished },
  };
}

export type Drafts = ReturnType<typeof useDrafts>;
