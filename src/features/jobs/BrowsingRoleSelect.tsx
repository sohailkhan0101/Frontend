import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { discoveryApi, type Named } from "../../api/discovery.api";

import { Select } from "../../components/ui/Select";
import { session } from "../../stores/session";
import { discoveryQuery, useDiscoveryText } from "./discoveryUi";

export function BrowsingRoleSelect({
  signedIn,
  value,
  onChange,
}: {
  signedIn: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const { say, name } = useDiscoveryText();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [chosen, setChosen] = useState<Named>();
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search]);

  const saved = useQuery({
    ...discoveryQuery,
    queryKey: ["jobs-saved-role", session.generation()],
    enabled: signedIn,
    queryFn: ({ signal }) => discoveryApi.browseRoles(signal),
  });
  const catalogue = useQuery({
    ...discoveryQuery,
    queryKey: ["jobs-browsing-roles", term],
    enabled: !signedIn,
    queryFn: ({ signal }) => discoveryApi.options("roles", term, 1, signal),
  });

  const roles = signedIn
    ? (saved.data ?? []).map((r) => ({
        ...r,
        id: r.browse_role_id,
        name_ar: r.name_ar ?? null,
      }))
    : (catalogue.data?.items ?? []);
  const active = roles.find((role) => role.id === value);
  const result = signedIn ? saved : catalogue;

  return (
    <div className="jobs-browsing-role">
      <Select
        label={say("Browsing for", "أتصفح فرص")}
        value={value}
        searchable={!signedIn}
        onSearchChange={setSearch}
        onValueChange={(id) => {
          setChosen(roles.find((role) => role.id === id));
          onChange(id);
        }}
      >
        <option value="">
          {signedIn
            ? say("All my roles", "كل أدواري")
            : say("All roles", "كل الأدوار")}
        </option>
        {value && !active && (
          <option value={value}>
            {chosen?.id === value
              ? name(chosen)
              : say("Selected role", "الدور المحدد")}
          </option>
        )}
        {roles.map((role) => (
          <option
            key={role.id}
            value={role.id}
            data-search={[role.name_en, role.name_ar].join(" ")}
          >
            {name(role)}
          </option>
        ))}
      </Select>
      {result.isError && (
        <button
          type="button"
          className="jobs-role-retry"
          onClick={() => void result.refetch()}
        >
          {say("Retry loading roles", "إعادة تحميل الأدوار")}
        </button>
      )}
    </div>
  );
}
