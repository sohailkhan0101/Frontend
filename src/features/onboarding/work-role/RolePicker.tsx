import { BriefcaseBusiness, Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type ApiError } from "../../../api/client";
import { roleText, type TaxonomyRole } from "../../../api/taxonomy.api";
import { Button, Card, EmptyState, Input } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import { RegistrationError } from "../../auth/RegistrationError";
import { activeCategories, categoryName } from "../../jobs/jobCategories";
import { getCategoryCodeForRole } from "./roleCategoryMap";

const pageSize = 8;
const categories = activeCategories();

export function RolePicker({
  search,
  onSearch,
  roles,
  catalog = roles,
  selected,
  onSelect,
  loading = false,
  error,
  retry,
  validation,
  searchLocally = false,
}: {
  search: string;
  onSearch: (value: string) => void;
  roles: readonly TaxonomyRole[];
  catalog?: readonly TaxonomyRole[];
  selected: TaxonomyRole | null;
  onSelect: (role: TaxonomyRole | null) => void;
  loading?: boolean;
  error?: ApiError | null;
  retry?: () => void;
  validation?: string;
  searchLocally?: boolean;
}) {
  const { t, locale } = usePreferences();
  const [category, setCategory] = useState("all");
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const selectedCard = useRef<HTMLLabelElement>(null);
  const revealSelection = useRef(false);

  useEffect(() => setVisibleCount(pageSize), [search, category]);
  useEffect(() => {
    if (!revealSelection.current) return;
    revealSelection.current = false;
    selectedCard.current?.scrollIntoView({ block: "nearest" });
  }, [selected?.id]);

  const selectedCategory = selected && getCategoryCodeForRole(selected);
  const availableCodes = new Set(catalog.map(getCategoryCodeForRole));
  if (selectedCategory) availableCodes.add(selectedCategory);
  const availableCategories = categories.filter(({ code }) => availableCodes.has(code));

  const matchesCategory = (role: TaxonomyRole) =>
    category === "all" || getCategoryCodeForRole(role) === category;
  const query = search.trim().toLowerCase();
  const orderedRoles = roles.filter((role) =>
    role.id !== selected?.id &&
    matchesCategory(role) &&
    (!searchLocally || !query || [
      role.name_en, role.name_ar, role.description_en, role.description_ar,
    ].some((text) => text?.toLowerCase().includes(query))),
  );
  if (selected && matchesCategory(selected)) orderedRoles.unshift(selected);

  return (
    <Card className="role-picker">
      <Input
        required
        label={t("roleSearch")}
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        placeholder={t("roleSearch")}
        maxLength={500}
      />
      <div className="role-picker-categories" role="group" aria-label={t("filterByCategory")}>
        <button
          type="button"
          className={`category-chip ${category === "all" ? "active" : ""}`}
          onClick={() => setCategory("all")}
          aria-pressed={category === "all"}
        >
          {t("allRoles")}
        </button>
        {availableCategories.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`category-chip ${category === item.code ? "active" : selectedCategory === item.code ? "has-selection" : ""}`}
            onClick={() => setCategory(item.code)}
            aria-pressed={category === item.code}
          >
            {selectedCategory === item.code && <Check size={14} aria-label={t("roleSelected")} />}
            {categoryName(item, locale)}
          </button>
        ))}
      </div>
      <div aria-busy={loading}>
        {error && (
          <div className="form-stack">
            <RegistrationError error={error} reveal={false} />
            {retry && <Button variant="secondary" onClick={retry}>{t("retry")}</Button>}
          </div>
        )}
        {orderedRoles.length ? (
          <fieldset className="role-list" aria-invalid={!!validation}>
            <legend className="sr-only">{t("roleSearch")}</legend>
            {orderedRoles.slice(0, visibleCount).map((role) => {
              const text = roleText(role, locale);
              const checked = selected?.id === role.id;
              return (
                <label
                  className={`role-card ${checked ? "selected" : ""}`}
                  key={role.id}
                  ref={checked ? selectedCard : undefined}
                  onClick={(event) => {
                    if (checked) {
                      event.preventDefault();
                      onSelect(null);
                    }
                  }}
                >
                  <input
                    type="radio"
                    aria-label={text.name}
                    aria-invalid={!!validation}
                    name="preferredRole"
                    value={role.id}
                    checked={checked}
                    onChange={() => {
                      revealSelection.current = true;
                      onSelect(role);
                    }}
                  />
                  <span className="role-icon"><BriefcaseBusiness size={20} /></span>
                  <span className="role-card-info">
                    <strong dir="auto">{text.name}</strong>
                    {text.description && <small dir="auto">{text.description}</small>}
                  </span>
                  <span className="radio-circle" aria-hidden="true">
                    {checked && <Check size={12} />}
                  </span>
                </label>
              );
            })}
          </fieldset>
        ) : loading ? (
          <p role="status">{t("working")}</p>
        ) : !error && (
          <EmptyState icon={<Search />} title={t("noRoles")} body={t("noRolesBody")} />
        )}
        {orderedRoles.length > visibleCount && (
          <div className="role-see-more-wrap">
            <button
              type="button"
              className="role-see-more-btn"
              onClick={() => setVisibleCount((count) => count + pageSize)}
            >
              {t("seeMore")}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {validation && <p role="alert" className="field-error">{validation}</p>}
    </Card>
  );
}
