/** For an ID card: large enough to tell its small digits apart. */
export function compressIdPhoto(file: File): Promise<File> {
  return compressImage(file, 1600, 0.85);
}

/**
 * Shrinks a photo to at most `maxWidth` pixels wide, as JPEG, before it is uploaded.
 * A file that the browser cannot read as an image is returned as it is; the server then
 * refuses it with a message.
 */
export async function compressImage(file: File, maxWidth = 800, quality = 0.7): Promise<File> {
  if (!file?.type?.startsWith("image/")) return file;

  // Not a data URL: that would hold a phone's large photo in memory a second time, as text,
  // and a phone short of memory closes or reloads the page.
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const scale = Math.min(1, maxWidth / image.naturalWidth);
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) return file;
    // Phones often leave the extension out.
    const name = `${(file.name || "security-photo").replace(/\.[^.]*$/, "")}.jpg`;
    return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
    // Frees the pixels at once.
    canvas.width = canvas.height = 0;
  }
}
