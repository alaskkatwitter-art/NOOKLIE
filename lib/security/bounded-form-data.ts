export async function boundedFormData(request: Request, maximum: number): Promise<FormData | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data') || !request.body) return null;
  if (Number(request.headers.get('content-length')) > maximum) return null;
  const reader = request.body.getReader();
  const parts: BlobPart[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximum) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      parts.push(new Uint8Array(value));
    }
    return await new Response(new Blob(parts), { headers: { 'Content-Type':type } }).formData();
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
