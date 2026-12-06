import { z } from "zod";
import { request } from "./client";

export function exportReport(url: string, filters: object, format: string) {
  return request(
    {
      url,
      params: { ...filters, format },
      responseType: "blob",
      transformResponse: (blob: Blob, headers) => {
        const disposition = String(headers["content-disposition"] || "");
        const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1],
          plain = /filename="?([^";]+)/i.exec(disposition)?.[1];
        let name = plain;
        try {
          if (encoded) name = decodeURIComponent(encoded);
        } catch {
          /* Use the plain filename when the encoded parameter is malformed. */
        }
        const safe = name
          ?.split(/[/\\]/)
          .pop()
          ?.replace(/[\u0000-\u001f]/g, "");
        return safe && blob instanceof Blob
          ? new File([blob], safe, { type: blob.type })
          : blob;
      },
    },
    z.instanceof(Blob),
    "access",
  );
}
