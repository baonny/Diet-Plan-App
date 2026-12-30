/**
 * Shrinks a photo so its longer side is at most `maxSide` pixels (a smaller photo keeps its
 * size) and returns it as a JPEG, turned the way the camera was held.
 */
export async function shrinkPhoto(file: Blob, maxSide = 1280, quality = 0.8): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(
    (cause: unknown) => {
      throw new Error('That file could not be read as a photo.', { cause })
    },
  )
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
  const canvas = new OffscreenCanvas(
    Math.round(image.width * scale),
    Math.round(image.height * scale),
  )
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('This browser could not shrink the photo.')

  // JPEG has no see-through, so see-through parts get a white background instead of black.
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.convertToBlob({ type: 'image/jpeg', quality })
}
