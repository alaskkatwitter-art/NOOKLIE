export function nookdocsWordCount(body: string) {
  return body.trim().match(/\S+/g)?.length ?? 0;
}
