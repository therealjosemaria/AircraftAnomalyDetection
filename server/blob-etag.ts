// Compressed HTTP reads may expose W/ tags. Corroborate the opaque version with
// authoritative metadata before using a strong tag for a conditional write.
export async function conditionalWriteEtag(
  observed: string | null,
  metadata: () => Promise<{ etag: string }>,
): Promise<string | null | undefined> {
  if (observed === null) return null;
  if (!observed) return undefined;
  if (!observed.startsWith('W/')) return observed;
  const current = await metadata();
  return observed.slice(2) === current.etag ? current.etag : undefined;
}
