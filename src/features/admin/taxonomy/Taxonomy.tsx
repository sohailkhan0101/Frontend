import { useEffect, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { authApi } from "../../../api/auth.api";
import { apiError, refreshAccess } from "../../../api/client";
import { guestPreview } from "../../../app/guestPreview";
import { Select } from "../../../components/ui/Select";
import { usePreferences } from "../../../stores/preferences";
import { useSession } from "../../../stores/session";
import { taxonomyApi } from "./api";
import {
  collections,
  field,
  guidance,
  hierarchy,
  label,
  referenceFields,
  related,
  shared,
  type Collection,
  type Row,
  type Store,
  type Params,
} from "./catalogue";
import { RoleLinks } from "./RoleLinks";
import { Editor, type Operation, type Choices } from "./Editor";
import { previewCatalogue } from "./preview";

let demo: Store | undefined;
export function Taxonomy() {
  const auth = useSession();
  return (
    <TaxonomySession
      key={auth.kind === "anonymous" ? auth.kind : auth.token}
      kind={auth.kind}
    />
  );
}
function TaxonomySession({ kind }: { kind: string }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Access kind={kind} />
    </QueryClientProvider>
  );
}
function Access({ kind }: { kind: string }) {
  const { locale } = usePreferences();
  const preview = guestPreview && kind === "anonymous";
  const access = useQuery({
    queryKey: ["access"],
    enabled: !preview,
    queryFn: async () => {
      if (kind === "anonymous") await refreshAccess();
      return authApi.me();
    },
  });
  const manage =
    preview || !!access.data?.permissions.includes("taxonomy.manage");
  if (!manage && !access.data?.permissions.includes("taxonomy.view"))
    return (
      <p role="status">
        {access.isFetching
          ? locale === "ar"
            ? "جارٍ التحميل…"
            : "Loading…"
          : locale === "ar"
            ? "تعذّر الوصول إلى التصنيف."
            : "Taxonomy access is unavailable."}
        {!access.isFetching && (
          <button onClick={() => void access.refetch()}>
            {locale === "ar" ? "تحديث" : "Refresh access"}
          </button>
        )}
      </p>
    );
  return (
    <Directory
      store={preview ? (demo ??= previewCatalogue()) : taxonomyApi}
      manage={manage}
    />
  );
}

export function taxonomyUrl(
  c: Collection,
  params: Record<string, string> = {},
) {
  return "/admin/taxonomy?" + new URLSearchParams({ view: c, ...params });
}
function Directory({ store, manage }: { store: Store; manage: boolean }) {
  const [params] = useSearchParams();
  const raw = params.get("view");
  const c = [...hierarchy, ...shared].find((k) => k === raw) ?? "roles";
  const role = c === "roles" ? params.get("role") || undefined : undefined;
  return (
    <Screen
      key={params.toString()}
      {...{ store, manage, c, role }}
      origin={
        [...hierarchy, ...shared].find((k) => k === params.get("origin")) ?? c
      }
      initialCategory={params.get("category") || ""}
      initialSub={params.get("subcategory") || ""}
    />
  );
}
function Screen({
  store,
  manage,
  c,
  role,
  initialCategory,
  initialSub,
  origin,
}: {
  store: Store;
  manage: boolean;
  c: Collection;
  origin: Collection;
  role?: string;
  initialCategory: string;
  initialSub: string;
}) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const name = (k: Collection) => collections[k][Number(ar)];
  const client = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"overview" | "links">("overview");
  const [editCollection, setEditCollection] = useState<Collection>(c);
  const parent = role && editCollection !== "roles" ? role : undefined;
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState(false);
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(1);
  const [operation, setOperation] = useState<Operation>();
  const [revision, setRevision] = useState(0);
  const filterKeys =
    c === "roles"
      ? (["categories", "subcategories", ...related] as const)
      : c === "subcategories"
        ? (["categories"] as const)
        : [];
  const branchFields = {
    category_id: initialCategory,
    subcategory_id: initialSub,
  };
  const visibleFilters = filterKeys.filter(
    (k) => !branchFields[referenceFields[k] as keyof typeof branchFields],
  );
  const lookupKeys = [
    ...new Set<keyof typeof referenceFields>(
      role
        ? related.some((k) => k === editCollection)
          ? [
              "categories",
              "subcategories",
              editCollection as (typeof related)[number],
            ]
          : ["categories", "subcategories"]
        : filterKeys,
    ),
  ];
  const lookups = useQueries({
    queries: lookupKeys.map((k) => ({
      queryKey: ["catalogue", "choices", k, manage],
      queryFn: async () => {
        const active = await store.list(k, { is_active: true });
        if (!manage) return active.rows;
        const inactive = await store.list(k, { is_active: false });
        return [
          ...new Map(
            [...active.rows, ...inactive.rows].map((row) => [row.id, row]),
          ).values(),
        ];
      },
    })),
  });
  const choices: Choices = Object.fromEntries(
    lookupKeys.map((k, i) => [k, lookups[i].data ?? []]),
  );
  const detail = useQuery({
    queryKey: ["catalogue", "detail", role, manage],
    enabled: !!role,
    queryFn: async () => {
      try {
        return await store.detail(role!);
      } catch (err) {
        if (!manage || apiError(err).status !== 404) throw err;
        return { record: await store.one("roles", role!), links: {} };
      }
    },
  });
  const paged = c === "roles" && !role;
  const args: Params = {
    is_active: !manage || filters.status !== "inactive",
    ...(manage && filters.deleted ? { include_deleted: true } : {}),
    ...(query.trim() ? { search: query.trim() } : {}),
    ...(paged ? { page, page_size: size } : {}),
  };
  for (const k of filterKeys)
    if (filters[referenceFields[k]])
      args[referenceFields[k]] = filters[referenceFields[k]];
  if (initialCategory) args.category_id = initialCategory;
  if (initialSub) args.subcategory_id = initialSub;
  const listing = useQuery({
    queryKey: ["catalogue", "list", c, args],
    enabled: !role,
    queryFn: () => store.list(c, args),
  });
  const editing = useQuery({
    queryKey: ["catalogue", "edit", editCollection, parent, operation?.id],
    enabled: manage && !!operation?.id,
    queryFn: () => store.one(editCollection, operation!.id!, parent),
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const total = listing.data?.total ?? 0;
  const pages = Math.max(
    1,
    paged ? (listing.data?.pages ?? 1) : Math.ceil(total / size),
  );
  useEffect(() => {
    if (listing.data && page > pages) setPage(pages);
  }, [page, pages, listing.data]);
  const pageRows = paged
    ? listing.data?.rows
    : listing.data?.rows.slice((page - 1) * size, page * size);
  // Lookup responses omit deletion state. Resolve it only for visible rows when the manager includes removed entries.
  const inspected = useQueries({
    queries: (manage && filters.deleted && !role ? (pageRows ?? []) : []).map(
      (row) => ({
        queryKey: ["catalogue", "inspect", c, row.id],
        queryFn: () => store.one(c, row.id),
      }),
    ),
  });
  const rows = pageRows?.map((row, i) => ({ ...row, ...inspected[i]?.data }));
  function updateFilter(key: string, value: string) {
    setFilters((old) => ({
      ...old,
      [key]: value,
      ...(key === "category_id" ? { subcategory_id: "" } : {}),
    }));
    setPage(1);
  }
  const resetTab = (v: typeof tab) => {
    setEditCollection(c);
    setTab(v);
    setPage(1);
    setOperation(undefined);
  };
  const status = (r: Row) =>
    r.is_deleted
      ? t("Removed", "مُزال")
      : r.is_active
        ? t("Active", "نشط")
        : t("Inactive", "غير نشط");
  const roleRow = detail.data?.record;
  const lookupName = (k: Collection, id: unknown) =>
    label(
      choices[k]?.find((r) => r.id === id),
      ar,
    );
  const title = role ? label(roleRow, ar) || name("roles") : name(c);
  function branchUrl(target: Collection, params: Record<string, string> = {}) {
    return taxonomyUrl(target, { ...params, origin });
  }
  const trail: { text: string; url: string }[] = [{ text: name(origin), url: taxonomyUrl(origin) }];
  if (initialCategory && origin === "categories")
    trail.push({
      text: lookupName("categories", initialCategory) || name("subcategories"),
      url: branchUrl("subcategories", { category: initialCategory }),
    });
  if (initialSub)
    trail.push({
      text: lookupName("subcategories", initialSub) || name("roles"),
      url: branchUrl("roles", {
        category: initialCategory,
        subcategory: initialSub,
      }),
    });
  if (role) trail.push({ text: title, url: "" });
  const back = trail.at(-2);
  function feedback(error: unknown) {
    return (
      <p role="alert">
        {apiError(error).status === 403
          ? t(
              "You do not have access to this action.",
              "لا تملك صلاحية تنفيذ هذا الإجراء.",
            )
          : t("Could not load these records.", "تعذّر تحميل السجلات.")}{" "}
        <button onClick={() => void client.invalidateQueries()}>
          {t("Retry", "إعادة المحاولة")}
        </button>
      </p>
    );
  }
  const create = () => {
    setEditCollection(c);
    setOperation({
      initial: {
        category_id: initialCategory || filters.category_id || "",
        subcategory_id: initialSub || filters.subcategory_id || "",
      },
    });
  };
  const actions = (row: Row, target: Collection = c) =>
    manage &&
    !row.is_deleted && (
      <div className="tax-actions">
        <button
          onClick={() => {
            setEditCollection(target);
            setOperation({ id: row.id });
          }}
        >
          <Pencil size={14} />
          {t("Edit", "تعديل")}
        </button>
        <button
          className="tax-remove"
          onClick={() => {
            setEditCollection(target);
            setOperation({ id: row.id, remove: true });
          }}
        >
          <Trash2 size={14} />
          {t("Remove", "إزالة")}
        </button>
      </div>
    );
  const showList = !role;
  const hasHierarchy = !role && (c === "roles" || c === "subcategories");
  const linkedTitle = (r: Row) => {
    const text = label(r, ar);
    if (r.is_deleted) return text;
    if (c === "roles")
      return (
        <Link
          to={branchUrl("roles", {
            role: r.id,
            category: initialCategory,
            subcategory: initialSub,
          })}
        >
          {text}
        </Link>
      );
    if (c === "categories")
      return (
        <Link to={branchUrl("subcategories", { category: r.id })}>{text}</Link>
      );
    if (c === "subcategories")
      return (
        <Link
          to={branchUrl("roles", {
            category: field(r, "category_id"),
            subcategory: r.id,
          })}
        >
          {text}
        </Link>
      );
    return text;
  };
  return (
    <>
      <header className="admin-staff-heading tax-heading">
        {back && (
          <div className="tax-path">
            <Link className="tax-back" to={back.url}>
              <ArrowLeft size={15} />
              {t("Back", "رجوع")}
            </Link>
            <nav aria-label={t("Breadcrumb", "مسار التنقل")}>
              <ol>
                {trail.map((item, i) => (
                  <li key={i}>
                    {i > 0 && <ChevronRight size={13} />}
                    {i < trail.length - 1 ? (
                      <Link to={item.url}>{item.text}</Link>
                    ) : (
                      <span aria-current="page">{item.text}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          </div>
        )}
        <div className="tax-title">
          <h1>{title}</h1>
          {roleRow && actions(roleRow, "roles")}
        </div>
        {roleRow?.profile_code && (
          <p>
            <bdi>{roleRow.profile_code}</bdi>
          </p>
        )}
      </header>
      <section className="admin-staff tax-directory">
        {role && (
          <div className="tax-tabs">
            {(["overview", "links"] as const).map((v, i) => (
              <button
                key={v}
                aria-pressed={tab === v}
                onClick={() => resetTab(v)}
              >
                {
                  [
                    t("Overview", "نظرة عامة"),
                    t("Names & related terms", "الأسماء والعناصر المرتبطة"),
                  ][i]
                }
              </button>
            ))}
          </div>
        )}
        {lookups.some((q) => q.isError) &&
          feedback(lookups.find((q) => q.isError)?.error)}
        {inspected.some((q) => q.isError) &&
          feedback(inspected.find((q) => q.isError)?.error)}
        {role && detail.isError && feedback(detail.error)}
        {role && detail.isPending && (
          <p role="status">{t("Loading role…", "جارٍ تحميل الدور…")}</p>
        )}
        {role && tab === "overview" && roleRow && (
          <div className="tax-detail">
            <dl>
              <div>
                <dt>{t("Hierarchy", "التسلسل المهني")}</dt>
                <dd>
                  {[
                    label(roleRow, ar, "category_name"),
                    label(roleRow, ar, "subcategory_name"),
                  ]
                    .filter(Boolean)
                    .join(" / ") || "—"}
                </dd>
              </div>
              <div>
                <dt>{t("Status", "الحالة")}</dt>
                <dd>{status(roleRow)}</dd>
              </div>
              {Object.entries(guidance).map(([key, names]) => (
                <div key={key}>
                  <dt>{names[Number(ar)]}</dt>
                  <dd>{label(roleRow, ar, key) || "—"}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {role && tab === "links" && detail.data && (
          <RoleLinks
            {...{ role, store, ar, manage, actions, feedback }}
            links={detail.data.links}
            add={(k) => {
              setEditCollection(k);
              setOperation({});
            }}
          />
        )}
        {showList && (
          <>
            <div className="staff-tools">
              {
                <label className="staff-search">
                  <Search size={17} />
                  <input
                    aria-label={t("Search", "بحث")}
                    type="search"
                    maxLength={500}
                    placeholder={t("Search", "بحث") + " · " + name(c)}
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>
              }
              {!role && (filterKeys.length > 0 || manage) && (
                <button
                  className="tax-filter-button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  <SlidersHorizontal size={16} />
                  {t("Filters", "عوامل التصفية")}
                </button>
              )}
              {manage && (
                <button className="admin-create" onClick={create}>
                  <Plus size={16} />
                  {t("Create", "إنشاء")}
                </button>
              )}
            </div>
            {expanded && (
              <div className="tax-filters">
                {visibleFilters.map((k) => (
                  <Select
                    key={k}
                    label={name(k)}
                    value={filters[referenceFields[k]] || ""}
                    onValueChange={(v) => updateFilter(referenceFields[k], v)}
                  >
                    <option value="">{t("All", "الكل")}</option>
                    {choices[k]
                      ?.filter(
                        (r) =>
                          k !== "subcategories" ||
                          !(initialCategory || filters.category_id) ||
                          r.category_id ===
                            (initialCategory || filters.category_id),
                      )
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {label(r, ar)}
                        </option>
                      ))}
                  </Select>
                ))}
                {manage && (
                  <>
                    <Select
                      label={t("Status", "الحالة")}
                      value={filters.status || ""}
                      onValueChange={(v) => updateFilter("status", v)}
                    >
                      <option value="">{t("Active", "نشط")}</option>
                      <option value="inactive">
                        {t("Inactive", "غير نشط")}
                      </option>
                    </Select>
                    <label className="tax-check">
                      <input
                        type="checkbox"
                        checked={!!filters.deleted}
                        onChange={(e) =>
                          updateFilter("deleted", e.target.checked ? "1" : "")
                        }
                      />
                      {t("Include removed", "تضمين العناصر المُزالة")}
                    </label>
                  </>
                )}
              </div>
            )}
            {!role && (
              <div className="tax-chips">
                {Object.entries(filters)
                  .filter(([, v]) => v)
                  .map(([key, v]) => {
                    const k = filterKeys.find(
                      (k) => referenceFields[k] === key,
                    );
                    const text = k
                      ? lookupName(k, v)
                      : key === "status"
                        ? t("Inactive", "غير نشط")
                        : t("Include removed", "تضمين العناصر المُزالة");
                    return (
                      text && (
                        <button key={key} onClick={() => updateFilter(key, "")}>
                          {text} ×
                        </button>
                      )
                    );
                  })}
              </div>
            )}
            <div className="staff-directory-body">
              <table className="staff-table tax-table">
                <thead>
                  <tr>
                    <th>{t("Name", "الاسم")}</th>
                    {hasHierarchy && <th>{t("Hierarchy", "التسلسل")}</th>}
                    {paged && <th>{t("Profile code", "رمز الملف المهني")}</th>}
                    <th>{t("Status", "الحالة")}</th>
                    {manage && <th>{t("Actions", "الإجراءات")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows?.map((r) => (
                    <tr key={r.id}>
                      <td>{linkedTitle(r)}</td>
                      {hasHierarchy && (
                        <td>
                          {paged
                            ? [
                                label(r, ar, "category_name"),
                                label(r, ar, "subcategory_name"),
                              ]
                                .filter(Boolean)
                                .join(" / ")
                            : lookupName("categories", r.category_id)}
                        </td>
                      )}
                      {paged && (
                        <td>
                          <bdi>{r.profile_code}</bdi>
                        </td>
                      )}
                      {!role && <td>{status(r)}</td>}
                      {manage && <td>{actions(r)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {listing.isError ? (
                feedback(listing.error)
              ) : listing.isPending ? (
                <p role="status">{t("Loading…", "جارٍ التحميل…")}</p>
              ) : (
                !total && (
                  <p>{t("No matching records.", "لا توجد سجلات مطابقة.")}</p>
                )
              )}
            </div>
            <footer className="staff-pagination">
              <div className="staff-page-summary">
                <span>
                  {t("Showing", "عرض")} {total ? (page - 1) * size + 1 : 0}–
                  {Math.min(page * size, total)} {t("of", "من")} {total}
                </span>
                <Select
                  label={t("Rows per page", "عدد الصفوف لكل صفحة")}
                  hideLabel
                  value={String(size)}
                  onValueChange={(v) => {
                    setSize(Number(v));
                    setPage(1);
                  }}
                >
                  {[5, 10, 25, 50].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </Select>
              </div>
              <nav aria-label={t("Pagination", "ترقيم الصفحات")}>
                <button
                  disabled={page <= 1}
                  aria-label={t("Previous", "السابق")}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={15} />
                </button>
                {[...new Set([1, page - 1, page, page + 1, pages])]
                  .filter((n) => n >= 1 && n <= pages)
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <button
                      key={n}
                      aria-current={n === page ? "page" : undefined}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  ))}
                <button
                  disabled={page >= pages}
                  aria-label={t("Next", "التالي")}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={15} />
                </button>
              </nav>
            </footer>
          </>
        )}
        {operation &&
          manage &&
          !lookups.some((q) => q.isPending || q.isError) &&
          (!operation.id || (editing.data && !editing.isFetching)) &&
          (editing.data?.is_deleted && operation.id ? (
            <p role="alert">
              {t("This record has been removed.", "تمت إزالة هذا السجل.")}{" "}
              <button onClick={() => setOperation(undefined)}>
                {t("Close", "إغلاق")}
              </button>
            </p>
          ) : (
            <Editor
              key={[editCollection, operation.id, revision].join("/")}
              {...{
                c: editCollection,
                role: parent,
                operation,
                store,
                ar,
                choices,
              }}
              record={operation.id ? editing.data : undefined}
              close={() => setOperation(undefined)}
              saved={() => {
                setOperation(undefined);
                void client.invalidateQueries({ queryKey: ["catalogue"] });
                if (operation.remove && role && !parent)
                  navigate(back?.url ?? taxonomyUrl("roles"), {
                    replace: true,
                  });
              }}
              reload={async () => {
                await editing.refetch();
                setRevision((n) => n + 1);
              }}
            />
          ))}
        {operation && editing.isError && feedback(editing.error)}
      </section>
    </>
  );
}
