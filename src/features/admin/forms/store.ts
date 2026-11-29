import { guestPreview } from "../../../app/guestPreview";
import { formsApi } from "./api";
import { createPreviewStore } from "./previewStore";

import { session } from "../../../stores/session";
const samples = guestPreview ? createPreviewStore() : undefined;
const previewStore = () =>
  session.get().kind === "anonymous" ? samples : undefined;

export function previewAnswers(versionId: string) {
  return previewStore()?.exampleAnswers(versionId);
}

export function draftDeletion() {
  return previewStore()?.deleteDraft;
}

export const formsStore: typeof formsApi = new Proxy(formsApi, {
  get(target, key: keyof typeof formsApi) {
    return previewStore()?.[key] ?? target[key];
  },
});
