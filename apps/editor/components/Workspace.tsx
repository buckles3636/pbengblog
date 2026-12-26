"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { site } from "../../../site/config";
import ArticleContent from "../../../shared/ArticleContent";
import { headings, type Block, type Post } from "../../../shared/content";
import HeadingOutline from "../../../shared/HeadingOutline";
import { publicationActive } from "../../../shared/publication";
import { signOut } from "../lib/api";
import { useDrafts } from "../lib/use-drafts";
import { usePublishing } from "../lib/use-publishing";
import ArticleFields from "./ArticleFields";
import ArticleLibrary from "./ArticleLibrary";
import HistoryPanel, { type Revision } from "./HistoryPanel";
import PublicationNotice from "./PublicationNotice";
import SessionActions from "./SessionActions";

const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => <p>Loading…</p>,
});

export default function Workspace() {
  const drafts = useDrafts();
  const { publication, offline, publish } = usePublishing(drafts);
  const [preview, setPreview] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { post, error } = drafts;
  const busy = drafts.busy || uploading;
  const deploying = publicationActive(publication?.job || null);
  const canPublish =
    publication && !offline && (!publication.enabled || (publication.available && !deploying));
  const blocks = post?.blocks;
  const outline = useMemo(() => headings(blocks ?? []), [blocks]);

  // A field may answer late, after another article was opened; that answer is dropped.
  function change(patch: Partial<Post>) {
    if (drafts.current.current?.id === post?.id) drafts.change(patch);
  }
  function showEditor() {
    setPreview(false);
    setHistoryOpen(false);
  }
  async function restore(revision: Revision) {
    if (await drafts.restore(revision)) showEditor();
  }
  async function openIdeas() {
    if (await drafts.settle()) window.location.assign("/ideas");
  }
  async function leave() {
    if (await drafts.settle()) await signOut().catch((e) => drafts.setError(e.message));
  }

  return (
    <>
      <SessionActions>
        {publication?.siteUrl && (
          <a
            className="website-link"
            href={publication.siteUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            View website
          </a>
        )}
        <button className="sign-out" onClick={leave} disabled={busy}>
          Sign out
        </button>
      </SessionActions>
      {!site.ideasUrl && (
        <nav className="workspace-tabs" aria-label="Workspace">
          <a href="/" aria-current="page">
            Articles
          </a>
          <button disabled={busy} onClick={openIdeas}>
            Project ideas
          </button>
        </nav>
      )}
      <div className="workspace-heading">
        <div>
          <h1>Articles</h1>
        </div>
        <span className="save-status" role="status">
          {drafts.status}
        </span>
      </div>
      <PublicationNotice publication={publication} error={offline} />
      {error && (
        <p className="error" role="alert">
          {error}{" "}
          {error.includes("Session expired") && (
            <a href="/login" target="_blank" rel="noopener noreferrer">
              Open sign in
            </a>
          )}
        </p>
      )}
      <div className="editor-layout">
        <ArticleLibrary
          posts={drafts.posts}
          selected={post?.id}
          disabled={busy}
          onSelect={(next) => drafts.select(next) && showEditor()}
          onCreate={async () => (await drafts.create()) && showEditor()}
        />
        <section className="document-panel">
          {post ? (
            <>
              <div className="toolbar">
                <button onClick={() => void drafts.save()} disabled={busy}>
                  Save draft
                </button>
                <button onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
                <button onClick={publish} disabled={busy || !canPublish} className="primary">
                  {!publication?.enabled
                    ? "Save snapshot"
                    : deploying
                      ? "Publishing…"
                      : "Publish to website"}
                </button>
                <button
                  onClick={() => setHistoryOpen(!historyOpen)}
                  aria-expanded={historyOpen}
                  aria-controls="revision-history"
                >
                  History
                </button>
              </div>
              {historyOpen && (
                <HistoryPanel
                  postId={post.id}
                  version={post.version}
                  busy={busy}
                  onRestore={restore}
                  onClose={() => setHistoryOpen(false)}
                />
              )}
              <div className="document-content">
                <ArticleFields
                  post={post}
                  busy={drafts.busy}
                  uploading={uploading}
                  onUploading={setUploading}
                  onChange={change}
                />
                <div className="writing-heading">
                  <h2>Body</h2>
                </div>
                {preview ? (
                  <ArticlePreview post={post} outline={outline} />
                ) : (
                  <div className="article-grid">
                    <div className="editing-area">
                      <Editor
                        key={`${post.id}-${drafts.editorKey}`}
                        blocks={post.blocks}
                        onChange={(blocks: Block[]) => change({ blocks })}
                      />
                    </div>
                    <HeadingOutline items={outline} editor />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="empty">No article selected.</div>
          )}
        </section>
      </div>
    </>
  );
}

function ArticlePreview({ post, outline }: { post: Post; outline: ReturnType<typeof headings> }) {
  return (
    <>
      <div className="preview-label">Draft preview</div>
      <h1>{post.title}</h1>
      <div className="article-grid">
        <div className="prose">
          <ArticleContent blocks={post.blocks} />
        </div>
        <HeadingOutline items={outline} />
      </div>
    </>
  );
}
