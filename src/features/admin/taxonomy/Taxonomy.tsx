import "./roleDetails.css";
import { AttachedForms } from "../forms/Attachments";
import { AdminPagination } from "../AdminPagination";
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
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  Ellipsis,
  LayoutGrid,
  ChevronDown,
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
  detailLabel,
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
import { directoryPage } from "./directory";
import { editableLinks } from "./roleAssociations";
import { RoleLinks } from "./RoleLinks";
import { Editor, type Operation, type Choices } from "./Editor";
import { getPreviewCatalogue } from "./preview";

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
      store={preview ? getPreviewCatalogue() : taxonomyApi}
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
function SubcategoryRoleCount({
  store,
  id,
  manage,
}: {
  store: Store;
  id: string;
  manage: boolean;
}) {
  const { locale } = usePreferences();
  const count = useQuery({
    queryKey: ["catalogue", "role-count", id, manage],
    queryFn: async () =>
      (
        await directoryPage(
          store,
          "roles",
          { subcategory_id: id, page: 1, page_size: 1 },
          manage,
        )
      ).total,
    staleTime: 60_000,
  });
  if (count.isError)
    return (
      <button type="button" onClick={() => void count.refetch()}>
        {locale === "ar" ? "إعادة المحاولة" : "Retry"}
      </button>
    );
  return <>{count.data?.toLocaleString(locale) ?? "…"}</>;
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
        ? operation && !operation.remove
          ? ["categories", "subcategories", ...related]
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
        return {
          record: await store.one("roles", role!),
          links: await editableLinks(store, role!),
        };
      }
    },
  });
  const paged = c === "roles" && !role;
  const args: Params = {
    ...(query.trim() ? { search: query.trim() } : {}),
    ...(paged ? { page, page_size: size } : {}),
  };
  for (const k of filterKeys)
    if (filters[referenceFields[k]])
      args[referenceFields[k]] = filters[referenceFields[k]];
  if (initialCategory) args.category_id = initialCategory;
  if (initialSub) args.subcategory_id = initialSub;
  const listing = useQuery({
    queryKey: ["catalogue", "list", c, args, manage],
    enabled: !role,
    queryFn: () => directoryPage(store, c, args, manage),
  });
  const editing = useQuery({
    queryKey: ["catalogue", "edit", c, operation?.id, operation?.remove],
    enabled: manage && !!operation?.id,
    queryFn: async () => {
      const id = operation!.id!;
      const [record, links] = await Promise.all([
        store.one(c, id),
        c === "roles" && !operation?.remove ? editableLinks(store, id) : {},
      ]);
      // An active child of a retired category can be absent from both directories.
      const parentId = field(record, "subcategory_id");
      const parent =
        c === "roles" &&
        !operation?.remove &&
        parentId &&
        !choices.subcategories?.some((row) => row.id === parentId)
          ? await store.one("subcategories", parentId)
          : undefined;
      return { record, links, parent };
    },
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
  const rows = paged
    ? listing.data?.rows
    : listing.data?.rows.slice((page - 1) * size, page * size);
  function updateFilter(key: string, value: string) {
    setFilters((old) => ({
      ...old,
      [key]: value,
      ...(key === "category_id" ? { subcategory_id: "" } : {}),
    }));
    setPage(1);
  }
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
  const title = role ? detailLabel(roleRow, ar) || name("roles") : name(c);
  function branchUrl(target: Collection, params: Record<string, string> = {}) {
    return taxonomyUrl(target, { ...params, origin });
  }
  const trail: { text: string; url: string }[] = [
    { text: name(origin), url: taxonomyUrl(origin) },
  ];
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
    setOperation({});
  };
  const actions = (row: Row) =>
    manage &&
    !row.is_deleted && (
      <div className="tax-actions">
        <button
          onClick={() => {
            setOperation({ id: row.id });
          }}
        >
          <Pencil size={14} />
          {t("Edit", "تعديل")}
        </button>
        <button
          className="tax-remove"
          onClick={() => {
            setOperation({ id: row.id, remove: true });
          }}
        >
          <Trash2 size={14} />
          {t("Remove", "إزالة")}
        </button>
      </div>
    );
  const showList = !role;
  const isSharedTerm = shared.some((collection) => collection === c);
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
      <header
        className={role ? "role-heading" : "admin-staff-heading tax-heading"}
      >
        {role ? (
          <>
            <nav
              className="role-crumbs"
              aria-label={t("Breadcrumb", "مسار التنقل")}
            >
              <Link to="/admin">{t("Home", "الرئيسية")}</Link>
              <ChevronRight size={13} />
              <Link to={taxonomyUrl("categories")}>
                {t("Taxonomy", "التصنيف")}
              </Link>
              {trail.map((item, i) => (
                <span key={i}>
                  <ChevronRight size={13} />
                  {item.url ? (
                    <Link to={item.url}>{item.text}</Link>
                  ) : (
                    <strong aria-current="page">{item.text}</strong>
                  )}
                </span>
              ))}
            </nav>
            <div className="role-toolbar">
              <h1>{t("Role Details", "تفاصيل الدور")}</h1>
              <Link to={back?.url ?? taxonomyUrl("roles")}>
                <ArrowLeft size={17} />
                {t("Back to Roles", "العودة إلى الأدوار")}
              </Link>
              {manage && roleRow && !roleRow.is_deleted && (
                <>
                  <button onClick={() => setOperation({ id: roleRow.id })}>
                    <Pencil size={16} />
                    {t("Edit", "تعديل")}
                  </button>
                  <details
                    className="role-more"
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget))
                        e.currentTarget.open = false;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.currentTarget.open = false;
                        e.currentTarget.querySelector("summary")?.focus();
                      }
                    }}
                  >
                    <summary aria-label={t("More actions", "إجراءات أخرى")}>
                      <Ellipsis size={19} />
                    </summary>
                    <button
                      onClick={(e) => {
                        e.currentTarget.closest("details")!.open = false;
                        setOperation({ id: roleRow.id, remove: true });
                      }}
                    >
                      <Trash2 size={16} />
                      {t("Remove", "إزالة")}
                    </button>
                  </details>
                </>
              )}
            </div>
          </>
        ) : (
          <>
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
            </div>
          </>
        )}
      </header>
      <section className="admin-staff tax-directory">
        {lookups.some((q) => q.isError) &&
          feedback(lookups.find((q) => q.isError)?.error)}
        {role && detail.isError && feedback(detail.error)}
        {role && detail.isPending && (
          <p role="status">{t("Loading role…", "جارٍ تحميل الدور…")}</p>
        )}
        {role && roleRow && detail.data && (
          <div className="role-detail">
            <div className="role-hero">
              <div>
                <h2>{title}</h2>
                <span
                  className="role-status"
                  data-active={!!roleRow.is_active && !roleRow.is_deleted}
                >
                  {status(roleRow)}
                </span>
                {roleRow.profile_code && <bdi>{roleRow.profile_code}</bdi>}
              </div>
            </div>
            <dl className="role-facts">
              <div>
                <dt>{guidance.description[Number(ar)]}</dt>
                <dd>{detailLabel(roleRow, ar, "description") || "—"}</dd>
              </div>
              <div>
                <dt>{t("Hierarchy", "التسلسل المهني")}</dt>
                <dd>
                  {["category_name", "subcategory_name"]
                    .map((key) => detailLabel(roleRow, ar, key))
                    .filter(Boolean)
                    .join(" / ") || "—"}
                </dd>
              </div>
              {(
                [
                  "typical_shift",
                  "credential_check",
                  "portfolio_note",
                  "equipment_note",
                  "physical_demands",
                ] as const
              ).map((key) => (
                <div key={key}>
                  <dt>{guidance[key][Number(ar)]}</dt>
                  <dd>{detailLabel(roleRow, ar, key) || "—"}</dd>
                </div>
              ))}
            </dl>
            <details key={roleRow.id} open className="role-attributes">
              <summary>
                <LayoutGrid size={22} />
                {t("Role Attributes", "سمات الدور")}
                <ChevronDown size={18} />
              </summary>
              <dl>
                <RoleLinks links={detail.data.links} ar={ar} />
              </dl>
            </details>
          </div>
        )}
        {manage && role && roleRow && (
          <details key={roleRow.id} className="forms-card">
            <summary>{t("Role questions", "أسئلة الدور")}</summary>
            <AttachedForms
              target={{ scope: "role", id: roleRow.id, label: title }}
              readOnly={!roleRow.is_active}
            />
          </details>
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
              {visibleFilters.length > 0 && (
                <button
                  className="tax-filter-button"
                  aria-controls="taxonomy-filters"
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
              <div className="tax-filters" id="taxonomy-filters">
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
                    const text = k && lookupName(k, v);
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
              <table className="staff-table tax-table" data-collection={c}>
                <thead>
                  <tr>
                    {paged && <th>{t("Profile code", "رمز الملف المهني")}</th>}
                    <th>
                      {isSharedTerm
                        ? t("English name", "الاسم بالإنجليزية")
                        : t("Name", "الاسم")}
                    </th>
                    {isSharedTerm && (
                      <th>{t("Arabic name", "الاسم بالعربية")}</th>
                    )}
                    {c === "categories" && <th>{t("Description", "الوصف")}</th>}
                    {hasHierarchy && <th>{t("Hierarchy", "التسلسل")}</th>}

                    {c === "subcategories" && (
                      <th>{t("Total roles", "عدد الأدوار")}</th>
                    )}
                    <th>{t("Status", "الحالة")}</th>
                    {manage && <th>{t("Actions", "الإجراءات")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows?.map((r) => (
                    <tr key={r.id}>
                      {paged && (
                        <td>
                          <bdi>{r.profile_code}</bdi>
                        </td>
                      )}
                      {isSharedTerm ? (
                        <>
                          <td>
                            <bdi lang="en" dir="ltr">
                              {field(r, "name_en") || "—"}
                            </bdi>
                          </td>
                          <td>
                            <bdi lang="ar" dir="rtl">
                              {field(r, "name_ar") || "—"}
                            </bdi>
                          </td>
                        </>
                      ) : (
                        <td>{linkedTitle(r)}</td>
                      )}
                      {c === "categories" && (
                        <td>{label(r, ar, "description") || "—"}</td>
                      )}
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
                      {c === "subcategories" && (
                        <td>
                          <SubcategoryRoleCount
                            store={store}
                            id={r.id}
                            manage={manage}
                          />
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
              <AdminPagination page={page} pages={pages} onChange={setPage} />
            </footer>
          </>
        )}
        {operation &&
          manage &&
          !lookups.some((q) => q.isPending || q.isError) &&
          (!operation.id || (editing.data && !editing.isFetching)) &&
          (editing.data?.record.is_deleted && operation.id ? (
            <p role="alert">
              {t("This record has been removed.", "تمت إزالة هذا السجل.")}{" "}
              <button onClick={() => setOperation(undefined)}>
                {t("Close", "إغلاق")}
              </button>
            </p>
          ) : (
            <Editor
              key={[c, operation.id, revision].join("/")}
              {...{
                c,
                operation,
                store,
                ar,
              }}
              choices={
                editing.data?.parent &&
                operation.id &&
                !choices.subcategories?.some(
                  (row) => row.id === editing.data.parent?.id,
                )
                  ? {
                      ...choices,
                      subcategories: [
                        ...(choices.subcategories ?? []),
                        editing.data.parent,
                      ],
                    }
                  : choices
              }
              branch={branchFields}
              refreshChoices={() => {
                void client.invalidateQueries({
                  queryKey: ["catalogue", "choices"],
                });
                void client.invalidateQueries({
                  queryKey: ["catalogue", "list"],
                });
                void client.invalidateQueries({ queryKey: ["access"] });
              }}
              record={operation.id ? editing.data?.record : undefined}
              initialLinks={operation.id ? editing.data?.links : undefined}
              close={() => {
                setOperation(undefined);
                void client.invalidateQueries({ queryKey: ["catalogue"] });
              }}
              saved={() => {
                setOperation(undefined);
                void client.invalidateQueries({ queryKey: ["catalogue"] });
                if (operation.remove && role)
                  navigate(back?.url ?? taxonomyUrl("roles"), {
                    replace: true,
                  });
              }}
              reload={async (id) => {
                if (id && id !== operation.id) {
                  setOperation({ id });
                  return;
                }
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
