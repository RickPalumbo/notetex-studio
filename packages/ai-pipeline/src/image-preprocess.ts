import sharp from "sharp";

export interface PreprocessedImageResult {
  enhancedBuffer: Buffer;
  mimeType: "image/png";
  width: number;
  height: number;
}

/**
 * Cleans a photo of handwritten notes or a whiteboard:
 * - auto-orients from EXIF
 * - normalizes lighting and suppresses light notebook grid/ruled lines
 * - sharpens ink strokes while keeping output optimal for VLM OCR and PDF figures
 */
export async function preprocessNoteImage(
  inputBuffer: Buffer,
  options?: { maxWidth?: number; highContrastScan?: boolean }
): Promise<PreprocessedImageResult> {
  const maxWidth = options?.maxWidth ?? 2000;
  const highContrast = options?.highContrastScan ?? true;

  let pipeline = sharp(inputBuffer)
    .rotate()
    .resize({
      width: maxWidth,
      withoutEnlargement: true,
      fit: "inside",
    });

  if (highContrast) {
    // Boost contrast and gently whiten paper background to reduce grid/shadows
    pipeline = pipeline
      .normalize()
      .linear(1.22, -26)
      .sharpen({ sigma: 0.8 });
  }

  const { data, info } = await pipeline.png({ compressionLevel: 7 }).toBuffer({
    resolveWithObject: true,
  });

  return {
    enhancedBuffer: data,
    mimeType: "image/png",
    width: info.width,
    height: info.height,
  };
}

/**
 * Crops a diagram/figure from a page image using normalized [ymin, xmin, ymax, xmax] (0..1000) coordinates.
 */
export async function cropFigureRegion(
  pageBuffer: Buffer,
  boxNormalized: [number, number, number, number]
): Promise<PreprocessedImageResult> {
  const meta = await sharp(pageBuffer).rotate().metadata();
  const imgW = meta.width ?? 1000;
  const imgH = meta.height ?? 1000;

  const [yMinN, xMinN, yMaxN, xMaxN] = boxNormalized;
  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  const left = clamp(Math.floor((xMinN / 1000) * imgW), 0, imgW - 10);
  const top = clamp(Math.floor((yMinN / 1000) * imgH), 0, imgH - 10);
  const right = clamp(Math.ceil((xMaxN / 1000) * imgW), left + 10, imgW);
  const bottom = clamp(Math.ceil((yMaxN / 1000) * imgH), top + 10, imgH);

  const { data, info } = await sharp(pageBuffer)
    .rotate()
    .extract({
      left,
      top,
      width: Math.max(10, right - left),
      height: Math.max(10, bottom - top),
    })
    .normalize()
    .linear(1.18, -18)
    .png({ compressionLevel: 6 })
    .toBuffer({ resolveWithObject: true });

  return {
    enhancedBuffer: data,
    mimeType: "image/png",
    width: info.width,
    height: info.height,
  };
}
