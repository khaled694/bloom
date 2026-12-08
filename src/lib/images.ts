/** Reads an image file, shrinks it to at most `max` px on its longest side and returns a data URL. */
export async function imageToDataUrl(file: Blob, max = 1280): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Could not open that image.'))
      i.src = url
    })
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.round(img.naturalWidth * scale)
    const h = Math.round(img.naturalHeight * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not process that image.')
    ctx.drawImage(img, 0, 0, w, h)
    const png = file.type === 'image/png' || file.type === 'image/gif'
    return canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** First image found on a paste or drop event, if any. */
export function imageFromTransfer(dt: DataTransfer | null): File | null {
  if (!dt) return null
  for (const item of Array.from(dt.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile()
  }
  return Array.from(dt.files ?? []).find((f) => f.type.startsWith('image/')) ?? null
}
