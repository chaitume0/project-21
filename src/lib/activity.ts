import { adminClient } from "./supabase/admin";

/** Records who did what, for the activity log on the Admin page. It never stops the action itself if the log can't be written. */
export async function logActivity(me: { id: string; username: string }, action: string, target?: string | null, detail?: unknown): Promise<void> {
  try {
    const { error } = await adminClient().from("activity_log").insert({ actor: me.id, actor_name: me.username, action, target: target ? String(target).slice(0, 300) : null, detail: detail ?? null });
    if (error) console.error("Activity log:", error.message);
  } catch (e) {
    console.error("Activity log:", e instanceof Error ? e.message : e);
  }
}
