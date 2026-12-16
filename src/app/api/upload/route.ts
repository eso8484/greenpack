import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import {
  ALLOWED_TYPES,
  MAX_SIZE_BYTES,
  SHOP_ASSETS_BUCKET,
  extFromName,
  sniffImageType,
} from "@/lib/image-bytes";

export const runtime = "nodejs";
export const maxDuration = 60;

const BUCKET = SHOP_ASSETS_BUCKET;

function safeFolder(input: string | null): string {
  if (!input) return "misc";
  return input
    .replace(/[^a-zA-Z0-9/_-]/g, "")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .slice(0, 100) || "misc";
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Sign in required" }, { status: 401 });
    }
    // Any signed-in account may upload (vendors, the owner's item photos), so
    // cap it: generous for photographing a whole catalogue, not for filling
    // the bucket.
    if (!(await rateLimit(`upload:${user.id}`, 120, 3600))) {
      return tooManyRequests("Too many uploads in a short time. Please wait a little and try again.");
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const folder = safeFolder(formData.get("folder") as string | null);

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ success: false, error: "No file uploaded" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: `Unsupported file type (${file.type || "unknown"}). Use JPEG, PNG, WebP, or GIF.` },
        { status: 400 }
      );
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Max 5 MB.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Validate by content, not the client-declared MIME. Reject anything whose
    // bytes aren't one of the allowed image formats, and store using the
    // sniffed type so the object is always served as a real image.
    const sniffedType = sniffImageType(buffer);
    if (!sniffedType || !ALLOWED_TYPES.includes(sniffedType)) {
      return NextResponse.json(
        { success: false, error: "File content is not a recognized image." },
        { status: 400 }
      );
    }

    const ext = extFromName(file.name || "upload.jpg");
    const path = `${user.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const admin = createAdminClient();

    const { error: uploadError } = await admin.storage
      .from(BUCKET)
      .upload(path, buffer, {
        contentType: sniffedType,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      console.error("POST /api/upload — storage upload failed", uploadError);
      return NextResponse.json(
        { success: false, error: uploadError.message || "Upload failed" },
        { status: 500 }
      );
    }

    const { data: publicData } = admin.storage.from(BUCKET).getPublicUrl(path);
    if (!publicData?.publicUrl) {
      return NextResponse.json(
        { success: false, error: "Could not resolve public URL" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, url: publicData.publicUrl, path });
  } catch (err) {
    console.error("POST /api/upload", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
