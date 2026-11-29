import { guestPreview } from "../../../app/guestPreview";
import { formsApi } from "./api";
import { createPreviewStore } from "./previewStore";

export const formsStore = guestPreview ? createPreviewStore() : formsApi;
