/** Convex caps a bytes value at 1MB. The browser shrinks images to fit. */
export const IMAGE_BYTES = 900_000;

/** The browser turns every photo and sponsor's logo into a JPEG, so anything else didn't come from our forms. */
export function isJpeg(bytes: ArrayBuffer): boolean {
  const head = new Uint8Array(bytes.slice(0, 3));
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}
