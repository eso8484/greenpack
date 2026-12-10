import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin, writeAudit } from "@/lib/admin-auth";
import { mapPackage } from "@/lib/packages";
import { firstIssue, PackageSaveSchema, saveError } from "@/lib/admin-package-schema";

/**
 * GET  /api/admin/packages — every package, active or hidden (Soup included),
 *      with all its sizes and contents. The admin's view, not the public one.
 * POST /api/admin/packages — create a package, its sizes and its contents in
 *      one atomic call (admin_upsert_package, migration 025).
 */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await createAdminClient()
    .from("packages")
    .select("*, package_options(*), package_items(*)")
    .order("sort_order", { ascending: true });
  if (error) {
    if (isMissingTable(error)) return migrationMissingResponse("025_packages");
    console.error("GET /api/admin/packages", error);
    return NextResponse.json({ success: false, error: "Failed to load packages" }, { status: 500 });
  }
  return NextResponse.json({ success: true, data: (data ?? []).map(mapPackage) });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = PackageSaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: firstIssue(parsed.error) }, { status: 400 });
  }

  const { package: fields, options, items } = parsed.data;
  const { data: id, error } = await createAdminClient().rpc("admin_upsert_package", {
    p_package: fields,
    p_options: options,
    p_items: items,
  });
  if (error) return saveError(error);

  await writeAudit({
    actorId: auth.userId,
    action: "package.create",
    entityType: "package",
    entityId: String(id),
    after: parsed.data,
  });
  return NextResponse.json({ success: true, data: { id } }, { status: 201 });
}
