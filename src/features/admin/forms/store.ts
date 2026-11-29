import { guestPreview } from "../../../app/guestPreview";
import { formsApi } from "./api";
import { createPreviewStore } from "./previewStore";

import { session } from "../../../stores/session";
const samples = guestPreview ? createPreviewStore() : undefined;
export const formsStore: typeof formsApi = new Proxy(formsApi, {
  get(target, key: keyof typeof formsApi) {
    return samples && session.get().kind === "anonymous"
      ? samples[key]
      : target[key];
  },
});
