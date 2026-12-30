import {
  BinaryBitmap,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from "@zxing/library";

export interface QrCropRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Converts a CSS-pixel selection rectangle into a clamped integer pixel crop
 * inside a captured bitmap. Returns null for empty, inverted, off-screen, or
 * invalid dimensions so callers never trigger IndexSizeError on getImageData.
 */
export function computeQrCropRegion(
  rect: QrCropRect,
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number
): PixelRect | null {
  if (
    !Number.isFinite(rect.left) ||
    !Number.isFinite(rect.top) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    !Number.isFinite(imageWidth) ||
    !Number.isFinite(imageHeight) ||
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    imageWidth < 1 ||
    imageHeight < 1 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return null;
  }

  const scaleX = imageWidth / viewportWidth;
  const scaleY = imageHeight / viewportHeight;

  const rawLeft = rect.left * scaleX;
  const rawTop = rect.top * scaleY;
  const rawRight = (rect.left + rect.width) * scaleX;
  const rawBottom = (rect.top + rect.height) * scaleY;

  const x = Math.max(0, Math.floor(rawLeft));
  const y = Math.max(0, Math.floor(rawTop));
  const right = Math.min(imageWidth, Math.ceil(rawRight));
  const bottom = Math.min(imageHeight, Math.ceil(rawBottom));

  const width = right - x;
  const height = bottom - y;

  if (width < 1 || height < 1) {
    return null;
  }

  return { x, y, width, height };
}

/**
 * Decodes a single QR code from raw RGBA pixels using @zxing/library.
 * Returns null if no QR code can be decoded.
 */
export function decodeQrFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): string | null {
  if (width < 1 || height < 1 || rgba.length < width * height * 4) {
    return null;
  }

  const pixelCount = width * height;
  const luminances = new Uint8ClampedArray(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const offset = i * 4;
    const alpha = rgba[offset + 3];
    if (alpha === 0) {
      luminances[i] = 255;
      continue;
    }
    luminances[i] =
      (rgba[offset] * 77 + rgba[offset + 1] * 150 + rgba[offset + 2] * 29) >> 8;
  }

  try {
    const source = new RGBLuminanceSource(luminances, width, height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const reader = new QRCodeReader();
    const result = reader.decode(bitmap);
    const text = result.getText();
    return text || null;
  } catch {
    return null;
  }
}

export interface DecodeRegionOptions {
  captureBoxLeft?: number;
  captureBoxTop?: number;
  captureBoxWidth?: number;
  captureBoxHeight?: number;
  viewportWidth?: number;
  viewportHeight?: number;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Invalid data URL");
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;,]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1] : "application/octet-stream";

  if (/;base64$/i.test(header)) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

/**
 * Decodes a QR code from a data URL (and optional CSS-pixel crop region) using
 * createImageBitmap + OffscreenCanvas so it works inside MV3 service workers
 * and extension pages alike. Converts data URLs locally instead of fetch() so
 * strict connect-src CSP (without data:) is never violated.
 */
export async function decodeQrDataUrlRegion(
  dataUrl: string,
  options?: DecodeRegionOptions
): Promise<string | null> {
  if (!dataUrl) {
    return null;
  }
  const blob = dataUrlToBlob(dataUrl);
  const bitmap = await createImageBitmap(blob);
  try {
    let crop: PixelRect = {
      x: 0,
      y: 0,
      width: bitmap.width,
      height: bitmap.height,
    };

    if (
      options &&
      typeof options.captureBoxLeft === "number" &&
      typeof options.captureBoxTop === "number" &&
      typeof options.captureBoxWidth === "number" &&
      typeof options.captureBoxHeight === "number" &&
      typeof options.viewportWidth === "number" &&
      typeof options.viewportHeight === "number"
    ) {
      const clamped = computeQrCropRegion(
        {
          left: options.captureBoxLeft,
          top: options.captureBoxTop,
          width: options.captureBoxWidth,
          height: options.captureBoxHeight,
        },
        bitmap.width,
        bitmap.height,
        options.viewportWidth,
        options.viewportHeight
      );
      if (!clamped) {
        return null;
      }
      crop = clamped;
    }

    const canvas = new OffscreenCanvas(crop.width, crop.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.drawImage(
      bitmap,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      crop.width,
      crop.height
    );
    const imageData = ctx.getImageData(0, 0, crop.width, crop.height);
    return decodeQrFromRgba(imageData.data, imageData.width, imageData.height);
  } finally {
    bitmap.close();
  }
}
