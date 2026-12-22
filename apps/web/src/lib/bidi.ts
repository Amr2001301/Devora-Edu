/**
 * Isolates user text (names, reasons) inside a translated sentence (FSI … PDI), so an Arabic name never
 * reorders the English around it, and the other way round. Use for strings; in JSX use <bdi>.
 */
export const iso = (s: string) => `\u2068${s}\u2069`;
