// Client-side downscaling before upload (owner request 2026-12-02). Pure helpers — unit-tested.
// 1600 px long edge keeps handwriting legible and matches the size Claude works at (larger images are
// downscaled by the API anyway, costing only upload time and storage).
export const MAX_EDGE_PX = 1600;
export const JPEG_QUALITY = 0.85;

/** Target size that fits within maxEdge on the long side, never upscaling. */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE_PX): { width: number; height: number; scale: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0, scale: 1 };
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
