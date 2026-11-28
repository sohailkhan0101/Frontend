// Use local preview screens with no account or backend writes in Codespaces.
export const guestPreview =
  import.meta.env.DEV && import.meta.env.VITE_GUEST_PREVIEW !== "false";
