import { usePreview } from "./PreviewContext";
import { useNavigate, useParams } from "react-router-dom";
import { guestPreview } from "../app/guestPreview";
import { screens, type ScreenId } from "./screens";
export function usePreviewNavigation() {
  const preview = usePreview();
  const navigate = useNavigate();
  const { screen } = useParams();
  const index = screens.findIndex((item) => item.id === screen);
  const current = screens[index] || screens[0];
  const go = (id: ScreenId, section?: string) =>
    navigate(
      `/${id}${id === "questionnaire" && preview.values.role ? "?role=" + encodeURIComponent(preview.values.role) : ""}${section ? `#${section}` : ""}`,
    );
  return {
    current,
    index,
    go,
    next: () => go(screens[Math.min(index + 1, screens.length - 1)].id),
    back: () => {
      if (guestPreview && current.id === "personal") {
        navigate("/jobs");
      } else if (
        current.id === "payment" &&
        preview.values.role === "data_entry_clerk"
      ) {
        go("work");
      } else {
        go(screens[Math.max(index - 1, 0)].id);
      }
    },
  };
}
