import { afterEach, expect, it } from "vitest";
import { http } from "../../../api/client";
import { session } from "../../../stores/session";
import {
  acceptDocument,
  grantConsent,
  policyState,
  policyText,
} from "./policies";

const adapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = adapter;
  session.clear();
});
it("reads a version publicly and records the worker's decisions with the reviewed versions", async () => {
  session.set("access", "fixture", 600);
  const terms = {
    version_id: "terms-v2",
    document_type: "terms_of_use",
    title_en: "Terms",
    required_action: "accepted",
  };
  const purpose = {
    id: "review",
    code: "profile_review",
    row_version: 3,
    current_event_id: "previous",
    decision: "granted",
    needs_renewal: true,
    is_required_for_onboarding: true,
  };
  const state = { outstanding_documents: [terms], consent_purposes: [purpose] };
  const calls: unknown[] = [];
  http.defaults.adapter = async (config) => {
    calls.push([
      config.method,
      config.url,
      config.data ? JSON.parse(config.data) : config.params,
    ]);
    const data =
      config.url === "/workers/me/policies"
        ? state
        : config.method === "get"
          ? { title_en: "Terms", content: { type: "doc" } }
          : {};
    return { config, status: 200, statusText: "OK", headers: {}, data };
  };
  const current = await policyState();
  await policyText(terms.version_id, "en");
  await acceptDocument(current.outstanding_documents[0], "en");
  await grantConsent(current.consent_purposes[0], "en");
  expect(calls).toEqual([
    ["get", "/workers/me/policies", undefined],
    ["get", "/policies/versions/terms-v2", { locale: "en" }],
    [
      "post",
      "/workers/me/policies/terms-v2/acceptance",
      { locale: "en", action: "accepted" },
    ],
    [
      "post",
      "/workers/me/consent-purposes/review/decisions",
      {
        locale: "en",
        decision: "granted",
        row_version: 3,
        previous_event_id: "previous",
      },
    ],
  ]);
});
