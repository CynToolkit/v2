/** Identifies the exact credentials a connection test ran for, so any edit makes it a new one. */
export const connectionTestFingerprint = (
  pluginName: string,
  values: Record<string, string | undefined>,
): string =>
  JSON.stringify([
    pluginName,
    Object.keys(values)
      .toSorted()
      .map((key) => [key, values[key] ?? ""]),
  ]);

/**
 * The key a remembered test result is stored under: a SHA-256 of the fingerprint, so the
 * credentials themselves are never written down. Identical in Node and in the browser.
 */
export const hashConnectionTestFingerprint = async (
  fingerprint: string,
): Promise<string | undefined> => {
  if (!globalThis.crypto?.subtle) return undefined;
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(fingerprint),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};
