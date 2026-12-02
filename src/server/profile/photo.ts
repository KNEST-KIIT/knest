import sharp from 'sharp'

/** What the member may send, and what is stored. */
export const MAX_PHOTO_UPLOAD_BYTES = 8 * 1024 * 1024
export const PHOTO_EDGE_PX = 640
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif'])

export type PhotoResult = { ok: true; bytes: Buffer } | { ok: false; error: string }

/**
 * Turns an uploaded picture into the one thing we keep: a square WebP, 640 px a side, with no metadata.
 * The format is read from the bytes, never from the file name or the declared type, so a renamed file is
 * judged by what it really is. Re-encoding also removes GPS position and camera details from phone photos.
 */
export async function preparePhoto(input: Buffer): Promise<PhotoResult> {
  try {
    const image = sharp(input, { failOn: 'error', limitInputPixels: 50_000_000 })
    const meta = await image.metadata()
    if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
      return { ok: false, error: 'Use a JPG, PNG or WebP photo.' }
    }
    if (!meta.width || !meta.height || meta.width < 200 || meta.height < 200) {
      return { ok: false, error: 'That photo is too small. Use one at least 200 pixels on each side.' }
    }
    const bytes = await image
      .rotate() // honour the camera's orientation before the metadata is dropped
      .resize(PHOTO_EDGE_PX, PHOTO_EDGE_PX, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer()
    return { ok: true, bytes }
  } catch {
    return { ok: false, error: 'We could not read that photo. Try a different file.' }
  }
}
