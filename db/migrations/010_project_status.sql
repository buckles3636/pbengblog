-- Project status as its own field. Does nothing where a downstream migration already added it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'posts' AND column_name = 'status') THEN
    RETURN;
  END IF;

  ALTER TABLE posts ADD COLUMN status text NOT NULL DEFAULT 'complete'
    CHECK (status IN ('progress', 'writeup', 'complete', 'soon'));

  -- Status used to be a tag. The tags stay; the website hides them.
  UPDATE posts p SET status = CASE
    WHEN EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
                 WHERE pt.post_id = p.id AND t.name ILIKE '%coming soon%') THEN 'soon'
    WHEN EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
                 WHERE pt.post_id = p.id AND t.name ILIKE '%in progress%') THEN 'progress'
    WHEN EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
                 WHERE pt.post_id = p.id AND t.name ILIKE '%awaiting writeup%') THEN 'writeup'
    ELSE 'complete'
  END;
END $$;
