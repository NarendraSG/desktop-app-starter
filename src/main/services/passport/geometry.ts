// Pure geometry for passport photos: where to crop.

export interface HeadMeasure {
  /** Horizontal centre of the face, in source pixels. */
  centerX: number;
  /** Top of the head (crown), in source pixels. */
  crownY: number;
  /** Bottom of the chin, in source pixels. */
  chinY: number;
}

export interface CropRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CropInput {
  head: HeadMeasure;
  /** Photo width / height. */
  aspect: number;
  /** Fraction of the photo height the head should fill at zoom 1. */
  targetHeadRatio: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

/** Share of the free vertical space (above the head) placed over the crown. */
const TOP_MARGIN_SHARE = 0.45;

export function computeCropRect(input: CropInput): CropRect {
  const { head, aspect, targetHeadRatio, zoom, offsetX, offsetY } = input;
  const headHeight = Math.max(1, head.chinY - head.crownY);
  const height = headHeight / targetHeadRatio / zoom;
  const width = height * aspect;
  const topMargin = (1 - targetHeadRatio) * TOP_MARGIN_SHARE;
  const left = head.centerX - width / 2 - offsetX * width;
  const top = head.crownY - topMargin * height - offsetY * height;
  return { left, top, width, height };
}

/** Crop used when no face is found: the largest centred rectangle of the right aspect. */
export function computeFallbackCrop(imageWidth: number, imageHeight: number, aspect: number): CropRect {
  let width = imageWidth;
  let height = width / aspect;
  if (height > imageHeight) {
    height = imageHeight;
    width = height * aspect;
  }
  return { left: (imageWidth - width) / 2, top: (imageHeight - height) / 2, width, height };
}

export interface CropPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Pixels of padding needed so `rect` (after rounding) lies fully inside the image. */
export function computeCropPadding(rect: CropRect, imageWidth: number, imageHeight: number): CropPadding {
  return {
    top: Math.max(0, Math.ceil(-rect.top)),
    left: Math.max(0, Math.ceil(-rect.left)),
    bottom: Math.max(0, Math.ceil(rect.top + rect.height - imageHeight)),
    right: Math.max(0, Math.ceil(rect.left + rect.width - imageWidth)),
  };
}
