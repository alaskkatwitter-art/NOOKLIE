// Optimize still JPEGs before upload, keeping the original if the browser
// cannot decode the file or the encoded result is larger.
export async function optimizeJpegUpload(file: File, maxDimension = 1600): Promise<File> {
  if (file.type !== 'image/jpeg' || file.size < 128 * 1024) return file;
  try {
    const signature = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    if (signature[0] !== 0xff || signature[1] !== 0xd8 || signature[2] !== 0xff) return file;
    const image = await createImageBitmap(file);
    try {
      const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return file;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      return result?.type === file.type && result.size > 0 && result.size < file.size
        ? new File([result], file.name, { type: file.type, lastModified: file.lastModified })
        : file;
    } finally {
      image.close();
    }
  } catch {
    return file;
  }
}
