import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin, writeAudit } from "@/lib/admin-auth";
import { mapPackage } from "@/lib/packages";
import { firstIssue, PackageSaveSchema, saveError } from "@/lib/admin-package-schema";

type Params = { params: Promise<{ id: string }> };

const UUID = z.string().uuid();

async function loadPackage(id: string) {
  return createAdminClient()
    .from("packages")
    .select("*, package_options(*), package_items(*)")
    .eq("id", id)
    .maybeSingle();
}

/** GET — one package as the editor needs it, hidden or not. */
export async function GET(_request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!UUID.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });
  }
  const { data, error } = await loadPackage(id);
  if (error) {
    if (isMissingTable(error)) return migrationMissingResponse("025_packages");
    return NextResponse.json({ success: false, error: "Failed to load the package" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });
  return NextResponse.json({ success: true, data: mapPackage(data) });
}

/** PUT — save details, sizes, prices and contents together, atomically. */
export async function PUT(request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!UUID.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });
  }

  const parsed = PackageSaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: firstIssue(parsed.error) }, { status: 400 });
  }

  const before = await loadPackage(id);
  if (before.error && isMissingTable(before.error)) return migrationMissingResponse("025_packages");
  if (!before.data) return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });

  const { package: fields, options, items } = parsed.data;
  const { error } = await createAdminClient().rpc("admin_upsert_package", {
    p_package: { ...fields, id },
    p_options: options,
    p_items: items,
  });
  if (error) return saveError(error);

  await writeAudit({
    actorId: auth.userId,
    action: "package.update",
    entityType: "package",
    entityId: id,
    before: before.data,
    after: parsed.data,
  });
  return NextResponse.json({ success: true, data: { id } });
}

const QuickSchema = z
  .object({
    is_active: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(100000).optional(),
  })
  .refine((v) => v.is_active !== undefined || v.sort_order !== undefined, "Nothing to change");

/** PATCH — the list's quick actions: hide/show and sort order. */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!UUID.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });
  }
  const parsed = QuickSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: firstIssue(parsed.error) }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before, error: readError } = await admin
    .from("packages")
    .select("id, name, is_active, sort_order")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    if (isMissingTable(readError)) return migrationMissingResponse("025_packages");
    return NextResponse.json({ success: false, error: "Failed to update" }, { status: 500 });
  }
  if (!before) return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });

  const { data, error } = await admin
    .from("packages")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, name, is_active, sort_order")
    .single();
  if (error) return NextResponse.json({ success: false, error: "Failed to update" }, { status: 500 });

  await writeAudit({
    actorId: auth.userId,
    action: parsed.data.is_active === undefined ? "package.reorder" : parsed.data.is_active ? "package.show" : "package.hide",
    entityType: "package",
    entityId: id,
    before,
    after: data,
  });
  return NextResponse.json({ success: true, data });
}
