import type { Data } from "@puckeditor/core";
import type { PageBuilderComponents, PageBuilderRootProps } from "./schema";

export type PageBuilderData = Data<PageBuilderComponents, PageBuilderRootProps>;

export type StoredPageBuilderDraft = {
  schemaVersion: 1;
  id: string;
  savedAt: string;
  data: PageBuilderData;
};

export type DraftReadResult =
  | { status: "found"; draft: StoredPageBuilderDraft }
  | { status: "missing" }
  | { status: "invalid"; raw: string };
