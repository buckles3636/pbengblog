import { useEffect, useRef, useState } from "react";
import type { PublicationStatus } from "../../../shared/publication";
import { api } from "./api";
import type { Drafts } from "./use-drafts";

const POLL_MS = 4000;

/** Publisher status, polled, and the publish action for the open draft. */
export function usePublishing(drafts: Drafts) {
  const [publication, setPublication] = useState<PublicationStatus | null>(null);
  const [offline, setOffline] = useState("");
  const starting = useRef(false);
  // A retry of the same version repeats the request id, so it never starts a second job.
  const request = useRef<{ key: string; id: string } | null>(null);

  async function refresh() {
    setPublication(await api<PublicationStatus>("/api/publications"));
    setOffline("");
  }

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await refresh().catch(() => setOffline("Unable to check publishing progress. Reconnecting…"));
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  async function publish() {
    if (starting.current) return;
    starting.current = true;
    try {
      if (!(await drafts.settle())) return;
      const post = drafts.current.current;
      if (!post) return;
      drafts.setBusy(true);
      drafts.setError("");
      const { id, version } = post;
      if (publication?.enabled) {
        const key = `${id}:${version}`;
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        const body = { postId: id, version, requestId: request.current.id };
        const { job } = await api("/api/publications", "POST", body);
        request.current = null;
        setPublication((value) => value && { ...value, job });
        const { published: _published, notionId: _notionId, ...snapshot } = post;
        drafts.markPublished(id, snapshot);
      } else {
        const saved = await api(`/api/posts/${id}/publish`, "POST", { version });
        drafts.markPublished(id, saved.published);
        drafts.setStatus("Snapshot saved");
      }
    } catch (error) {
      drafts.setError((error as Error).message);
      void refresh().catch(() => {});
    } finally {
      drafts.setBusy(false);
      starting.current = false;
    }
  }

  return { publication, offline, publish };
}
