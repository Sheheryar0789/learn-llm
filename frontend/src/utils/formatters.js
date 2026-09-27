/**
 * Formats a string by truncating in the middle with ellipses if it exceeds maxLength.
 * Preserves the file extension when applicable.
 * 
 * Example:
 * truncateMiddle("molecular_biology_cellular_respiration_final_notes.pdf", 24)
 * -> "molecular_bio...notes.pdf"
 */
export function truncateMiddle(name, maxLength = 24) {
  if (!name || typeof name !== 'string') return '';
  if (name.length <= maxLength) return name;

  // Check for extension
  const lastDotIndex = name.lastIndexOf('.');
  if (lastDotIndex > 0 && lastDotIndex > name.length - 8) {
    const ext = name.slice(lastDotIndex);
    const base = name.slice(0, lastDotIndex);
    const available = maxLength - ext.length - 3; // 3 for '...'
    if (available > 4) {
      const frontChars = Math.ceil(available / 2);
      const backChars = Math.floor(available / 2);
      return `${base.slice(0, frontChars)}...${base.slice(-backChars)}${ext}`;
    }
  }

  // General middle truncation
  const frontChars = Math.ceil((maxLength - 3) / 2);
  const backChars = Math.floor((maxLength - 3) / 2);
  return `${name.slice(0, frontChars)}...${name.slice(-backChars)}`;
}

/**
 * Formats ISO date into human-readable string.
 */
export function formatDate(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch (e) {
    return '';
  }
}
