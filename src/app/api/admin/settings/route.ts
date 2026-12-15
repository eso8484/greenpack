import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin, writeAudit } from "@/lib/admin-auth";
import { getStoreSettings, invalidateStoreSettings } from "@/lib/store-settings";
import { aiConfig } from "@/lib/ai/config";
import { speechConfig } from "@/lib/ai/speech";

/**
 * GET   /api/admin/settings — the owner's switches, and whether a model is
 *       configured (the assistant needs both).
 * PATCH /api/admin/settings — flip a switch. Audit-logged; lands on this server
 *       now and everywhere within the settings cache's 30 s.
 */
const PatchSchema = z
  .object({
    customisation_enabled: z.boolean().optional(),
    assistant_enabled: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  invalidateStoreSettings();
  const settings = await getStoreSettings();
  const config = aiConfig();
  const speech = speechConfig();
  return NextResponse.json({
    success: true,
    data: {
      ...settings,
      assistantConfigured: Boolean(config),
      model: config ? { provider: config.provider, text: config.model, vision: config.visionModel } : null,
      limits: config ? { perPersonPerDay: config.dailyLimit, storePerDay: config.globalDailyLimit } : null,
      // Voice needs SPITCH_API_KEY as well as the assistant. Never the key itself.
      voice: speech ? { provider: "Spitch", storePerDay: speech.dailyLimit } : null,
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid change" }, { status: 400 });

  const admin = createAdminClient();
  const { data: before, error: readError } = await admin.from("store_settings").select("key, value");
  if (readError) {
    if (isMissingTable(readError)) return migrationMissingResponse("027_customisation_and_assistant");
    return NextResponse.json({ success: false, error: "Failed to load settings" }, { status: 500 });
  }

  const now = new Date().toISOString();
  const rows = Object.entries(parsed.data).map(([key, value]) => ({ key, value, updated_at: now, updated_by: auth.userId }));
  const { error } = await admin.from("store_settings").upsert(rows, { onConflict: "key" });
  if (error) return NextResponse.json({ success: false, error: "Failed to save" }, { status: 500 });

  invalidateStoreSettings();
  for (const row of rows) {
    await writeAudit({
      actorId: auth.userId,
      action: `setting.${row.key}.${row.value ? "on" : "off"}`,
      entityType: "store_setting",
      entityId: row.key,
      before: (before ?? []).find((b: { key: string }) => b.key === row.key) ?? null,
      after: { key: row.key, value: row.value },
    });
  }
  return NextResponse.json({ success: true, data: await getStoreSettings() });
}
