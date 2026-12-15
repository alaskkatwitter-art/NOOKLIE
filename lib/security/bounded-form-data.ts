export async function boundedFormData(request: Request, maximum: number): Promise<FormData | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data') || !request.body) return null;
  if (Number(request.headers.get('content-length')) > maximum) return null;

  let bytes = 0;
  const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > maximum) {
        controller.error(new Error('Multipart body exceeds the upload limit'));
        return;
      }
      controller.enqueue(chunk);
    },
  }));
  try {
    return await new Response(limited, { headers: { 'Content-Type': type } }).formData();
  } catch {
    return null;
  }
}
