import { afterEach, expect, it } from "vitest";
import { AxiosError, AxiosHeaders } from "axios";
import { http } from "./client";
import { documentsApi } from "./documents.api";
import { workerApi } from "./worker.api";
import { session } from "../stores/session";
const adapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = adapter;
  session.clear();
});

it("uploads browser FormData with access auth and without a JSON content type", async () => {
  session.set("access", "test-token", 900);
  http.defaults.adapter = async (config) => {
    expect(config.headers.get("Authorization")).toBe("Bearer test-token");
    expect(config.data).toBeInstanceOf(FormData);
    expect(config.data.get("document_type_id")).toBe(
      "a0af8f41-c6c3-4b28-b357-a1c0bd54c317",
    );
    expect(config.headers.get("Content-Type")).not.toBe("application/json");
    return {
      config,
      status: 201,
      statusText: "Created",
      headers: new AxiosHeaders(),
      data: {
        id: "a0af8f41-c6c3-4b28-b357-a1c0bd54c317",
        document_type_id: "a0af8f41-c6c3-4b28-b357-a1c0bd54c317",
        file_status: "uploaded",
        original_filename: "test.pdf",
        mime_type: "application/pdf",
        size_bytes: 4,
        uploaded_at: "2026-01-01T00:00:00Z",
        issued_on: null,
        expires_on: null,
        row_version: 1,
      },
    };
  };
  await documentsApi.upload(
    "a0af8f41-c6c3-4b28-b357-a1c0bd54c317",
    new File(["test"], "test.pdf", { type: "application/pdf" }),
  );
});
it("only interprets the documented missing-resource code as an absent identity", async () => {
  session.set("access", "test-token", 900);
  let code = "worker_not_found";
  http.defaults.adapter = async (config) => {
    throw new AxiosError("Not found", "ERR_BAD_REQUEST", config, undefined, {
      config,
      status: 404,
      statusText: "Not found",
      headers: new AxiosHeaders(),
      data: { error: { code, message: "Missing" } },
    });
  };
  await expect(workerApi.identity()).rejects.toMatchObject({
    code: "worker_not_found",
  });
  code = "identity_document_not_found";
  expect(await workerApi.identity()).toBeNull();
});
