// "Range_David_Epstein" -> "Range David Epstein" (display only; the stored title is unchanged)
export const prettyTitle = (t = '') => t.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();

export const formatSize = (bytes) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
