"use client";
import { BlockNoteSchema, combineByGroup } from "@blocknote/core";
import { SideMenuExtension, filterSuggestionItems } from "@blocknote/core/extensions";
import { BlockNoteView } from "@blocknote/mantine";
import {
  useCreateBlockNote,
  useExtensionState,
  SideMenu,
  SideMenuController,
  DragHandleButton,
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
} from "@blocknote/react";
import {
  createReactMathBlockSpec,
  createReactInlineMathSpec,
  getMathSlashMenuItems,
  locales,
} from "@blocknote/math-block";
import { en } from "@blocknote/core/locales";
import "@blocknote/mantine/style.css";
import type { Block } from "../../../shared/content";
import { useDarkTheme } from "../../../shared/ThemeToggle";
import { uploadMedia } from "../lib/api";

const schema = BlockNoteSchema.create().extend({
  blockSpecs: { mathBlock: createReactMathBlockSpec() },
  inlineContentSpecs: { math: createReactInlineMathSpec() },
});

function BlockSideMenu() {
  const heading = useExtensionState(SideMenuExtension, {
    selector: (state) => state?.block.type === "heading",
  });
  return <SideMenu>{heading ? <DragHandleButton /> : undefined}</SideMenu>;
}

export default function Editor({
  blocks,
  onChange,
}: {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
}) {
  const dark = useDarkTheme();
  const editor = useCreateBlockNote({
    schema,
    dictionary: { ...en, math: locales.en },
    initialContent: blocks.length ? (blocks as any) : undefined,
    uploadFile: (file) => uploadMedia(file),
  });
  return (
    <BlockNoteView
      editor={editor}
      theme={dark ? "dark" : "light"}
      sideMenu={false}
      slashMenu={false}
      onChange={() => onChange(editor.document as unknown as Block[])}
    >
      <SideMenuController sideMenu={BlockSideMenu} />
      <SuggestionMenuController
        triggerCharacter="/"
        getItems={async (query) =>
          filterSuggestionItems(
            combineByGroup(getDefaultReactSlashMenuItems(editor), getMathSlashMenuItems(editor)),
            query,
          )
        }
      />
    </BlockNoteView>
  );
}
