import { useNavigate, useParams } from "react-router-dom";
import { guestPreview } from "../app/guestPreview";
import { screens, type ScreenId } from "./screens";
export function usePreviewNavigation() {
  const navigate = useNavigate();
  const { screen } = useParams();
  const index = screens.findIndex((item) => item.id === screen);
  const current = screens[index] || screens[0];
  const go = (id: ScreenId, section?: string) =>
    navigate(`/preview/${id}${section ? `#${section}` : ""}`);
  return {
    current,
    index,
    go,
    next: () => go(screens[Math.min(index + 1, screens.length - 1)].id),
    back: () => {
      if (guestPreview && current.id === "personal") {
        navigate("/jobs");
      } else {
        go(screens[Math.max(index - 1, 0)].id);
      }
    },
  };
}
