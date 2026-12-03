/** Browser helper: save position / completion. keepalive lets it finish during unload. */
export async function postProgress(body: { lessonId: string; seconds?: number; complete?: boolean }): Promise<{ ok: boolean; completed?: boolean }> {
  try {
    const res = await fetch("/api/progress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    });
    return res.ok ? ((await res.json()) as { ok: boolean; completed?: boolean }) : { ok: false };
  } catch {
    return { ok: false };
  }
}
