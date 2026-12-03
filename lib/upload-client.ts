"use client";

import * as tus from "tus-js-client";
import type { StorageUpload, VideoUpload } from "@/app/admin/lessons/actions";

type Progress = (fraction: number) => void;
export type RunningUpload = { promise: Promise<void>; abort: () => void };

const RETRIES = [0, 3000, 5000, 10000, 20000, 60000];

function run(upload: tus.Upload): RunningUpload {
  return {
    promise: new Promise<void>((resolve, reject) => {
      upload.options.onSuccess = () => resolve();
      upload.options.onError = (e) => reject(e);
      upload.findPreviousUploads().then((prev) => {
        if (prev[0]) upload.resumeFromPreviousUpload(prev[0]);
        upload.start();
      }, () => upload.start());
    }),
    abort: () => void upload.abort(true),
  };
}

/** Supabase Storage resumable upload with a server-signed token (x-signature). */
export function uploadToStorage(s: StorageUpload, file: File, onProgress: Progress): RunningUpload {
  return run(new tus.Upload(file, {
    endpoint: s.endpoint,
    headers: { apikey: s.apikey, "x-signature": s.token },
    retryDelays: RETRIES,
    uploadDataDuringCreation: true,
    removeFingerprintOnSuccess: true,
    chunkSize: 6 * 1024 * 1024, // Supabase requires exactly 6 MB chunks
    metadata: { bucketName: s.bucket, objectName: s.path, contentType: file.type, cacheControl: "3600" },
    onProgress: (sent, total) => onProgress(total ? sent / total : 0),
  }));
}

/** Bunny Stream TUS upload with server-signed headers. */
export function uploadToBunny(v: VideoUpload, file: File, title: string, onProgress: Progress): RunningUpload {
  return run(new tus.Upload(file, {
    endpoint: v.endpoint,
    headers: v.headers,
    retryDelays: RETRIES,
    removeFingerprintOnSuccess: true,
    metadata: { filetype: file.type || "video/mp4", title },
    onProgress: (sent, total) => onProgress(total ? sent / total : 0),
  }));
}

/** Read an audio file's duration in the browser (no server-side processing). */
export function audioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => { URL.revokeObjectURL(url); resolve(v); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null);
    a.onerror = () => done(null);
    setTimeout(() => done(null), 15000);
    a.src = url;
  });
}

export function prettyBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
