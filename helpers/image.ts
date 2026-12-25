import { LIMITS } from '@/convex/lib/registration';

/**
 * Shrink a photo or screenshot to a JPEG small enough to submit. Phone photos
 * are often 5MB or more, far bigger than anyone needs to see them. `maxSide`
 * is the longest side in pixels; it goes lower if the file is still too big.
 */
export async function compressImage(file: File, maxSide: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Image has no size');

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    for (const side of [maxSide, maxSide * 0.75, maxSide * 0.5]) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      // JPEG has no transparency, so without this clear areas turn black.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (blob && blob.size <= LIMITS.imageBytes) return blob;
    }
    throw new Error('Image is still too large');
  } finally {
    URL.revokeObjectURL(url);
  }
}
