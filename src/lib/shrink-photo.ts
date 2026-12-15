/**
 * Shrink a photo in the browser before it is uploaded — browser-only.
 *
 * Phone photos are 3–12 MB, often over the 5 MB upload limit, and far larger
 * than any place they are shown. Drawing one onto a canvas also turns whatever
 * the browser can decode (an iPhone's HEIC, in Safari) into a plain JPEG.
 * Transparent pixels become white, not black (a cut-out PNG drawn straight
 * into a JPEG goes black).
 */
export async function shrinkPhoto(file: Blob, longEdge: number, quality = 0.85): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("unreadable"));
      el.src = url;
    });
    const scale = Math.min(1, longEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("unreadable"))), "image/jpeg", quality)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
