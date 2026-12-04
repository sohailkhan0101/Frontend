import { useState, type ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { refreshAccess } from "../../api/client";
import { useSession } from "../../stores/session";
import { usePreferences } from "../../stores/preferences";
import { guestPreview } from "../../app/guestPreview";
import { getSafeNext } from "../../lib/safeNext";
import { Link, useLocation } from "react-router-dom";

export function ReviewSession({
  children,
}: {
  children: (preview: boolean) => ReactNode;
}) {
  const auth = useSession();
  return (
    <Session
      key={auth.kind === "anonymous" ? auth.kind : auth.token}
      kind={auth.kind}
    >
      {children}
    </Session>
  );
}
function Session({
  children,
  kind,
}: {
  children: (preview: boolean) => ReactNode;
  kind: string;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, refetchOnWindowFocus: false },
        },
      }),
  );
  const { pathname, search } = useLocation();
  const liveDraft =
    pathname === "/profile/reviews" &&
    !!new URLSearchParams(search).get("occupation");
  const liveNotification = /^\/reviews\/[0-9a-f-]{36}$/i.test(pathname);
  const preview =
    guestPreview && kind === "anonymous" && !liveNotification && !liveDraft;
  return (
    <QueryClientProvider client={client}>
      {preview || kind === "access" ? (
        children(preview)
      ) : (
        <Restore anonymous={kind === "anonymous"} />
      )}
    </QueryClientProvider>
  );
}
function Restore({ anonymous }: { anonymous: boolean }) {
  const { locale } = usePreferences();
  const { pathname } = useLocation();
  const next = new URLSearchParams({ next: pathname });
  const restore = useQuery({
    queryKey: ["restore"],
    enabled: anonymous,
    queryFn: async () => {
      await refreshAccess();
      return true;
    },
  });
  return restore.isFetching ? (
    <p role="status">{locale === "ar" ? "جارٍ التحميل…" : "Loading…"}</p>
  ) : (
    <p>
      <Link to={"/login?" + next} onClick={() => getSafeNext(next)}>
        {locale === "ar"
          ? "تسجيل الدخول للوصول إلى المراجعات"
          : "Sign in to access reviews"}
      </Link>
    </p>
  );
}
