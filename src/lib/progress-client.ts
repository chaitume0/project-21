"use client";
import { browserClient } from "./supabase/browser";
import type { ProgressEvent } from "./progress-stages";

/** Reads a streamed run: calls onProgress for every update and returns the final result. */
export async function readRunStream<T>(res: Response, onProgress: (p: ProgressEvent) => void): Promise<T> {
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.includes("ndjson")) {
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error ?? `The request failed (${res.status})`);
    return j as T; // an older, non-streaming answer
  }
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let result: T | undefined;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const ev = JSON.parse(line);
      if (ev.type === "progress") onProgress(ev);
      else if (ev.type === "result") result = ev.data as T;
      else if (ev.type === "error") throw new Error(ev.message);
    }
  }
  if (result === undefined) throw new Error("The connection closed before the run finished. The server may have run out of time, so try a smaller folder or split it into parts.");
  return result;
}

/** Uploads to the signed URL and reports real progress. Falls back to the normal upload if the progress route is not accepted. */
export async function uploadWithProgress(blob: Blob, path: string, token: string, onProgress: (done: number, total: number) => void): Promise<void> {
  const viaLibrary = async () => {
    const up = await browserClient().storage.from("uploads").uploadToSignedUrl(path, token, blob);
    if (up.error) throw new Error(`Upload failed: ${up.error.message}`);
    onProgress(blob.size, blob.size);
  };
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key || typeof XMLHttpRequest === "undefined") return viaLibrary();
  try {
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", `${base}/storage/v1/object/upload/sign/uploads/${path.split("/").map(encodeURIComponent).join("/")}?token=${encodeURIComponent(token)}`);
      xhr.setRequestHeader("apikey", key);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`status ${xhr.status}`)));
      xhr.onerror = () => reject(new Error("network"));
      const fd = new FormData();
      fd.append("cacheControl", "3600");
      fd.append("", blob);
      xhr.send(fd);
    });
    onProgress(blob.size, blob.size);
  } catch {
    await viaLibrary();
  }
}

/** Gets a one-time upload URL from the app, then uploads with progress. Returns the storage path. */
export async function uploadBlobWithProgress(blob: Blob, ext: "zip" | "xlsx", onProgress: (done: number, total: number) => void): Promise<string> {
  const r = await fetch("/api/ltt/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ext }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Could not start the upload");
  await uploadWithProgress(blob, j.path, j.token, onProgress);
  return j.path as string;
}
