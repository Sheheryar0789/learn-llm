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

/**
 * Cleans raw LaTeX math notation, arrow strings, and mathematical relations
 * into beautiful typographic symbols. Specifically transforms `($\leftarrow$)`
 * or `$\leftarrow$` into `←`, `\rightarrow` into `→`, and handles Greek/math symbols.
 * 
 * Example:
 * cleanLatexAndArrows("Step 1 ($\leftarrow$) previous condition")
 * -> "Step 1 (←) previous condition"
 */
export function cleanLatexAndArrows(text) {
  if (!text || typeof text !== 'string') return '';

  let res = text;

  // 1. Direct parenthesized arrows like `($\leftarrow$)`, `($\rightarrow$)`, `(\leftarrow)`, `(\\leftarrow)` -> transform into bare arrow
  // Handle double arrows first (case-sensitive)
  res = res.replace(/\(\s*\$?(\\+)?Leftrightarrow\$?\s*\)/g, '⇔');
  res = res.replace(/\(\s*\$?(\\+)?Leftarrow\$?\s*\)/g, '⇐');
  res = res.replace(/\(\s*\$?(\\+)?Rightarrow\$?\s*\)/g, '⇒');
  res = res.replace(/\(\s*\$?(\\+)?leftrightarrow\$?\s*\)/g, '↔');
  res = res.replace(/\(\s*\$?(\\+)?leftarrow\$?\s*\)/g, '←');
  res = res.replace(/\(\s*\$?(\\+)?rightarrow\$?\s*\)/g, '→');
  res = res.replace(/\(\s*\$?(\\+)?to\$?\s*\)/g, '→');
  res = res.replace(/\(\s*\$?(\\+)?gets\$?\s*\)/g, '←');
  res = res.replace(/\(\s*\$?(\\+)?uparrow\$?\s*\)/gi, '↑');
  res = res.replace(/\(\s*\$?(\\+)?downarrow\$?\s*\)/gi, '↓');
  res = res.replace(/\(\s*([←→↔⇐⇒↑↓])\s*\)/g, '$1');

  // 2. Bracketed or dollar-enclosed arrows like `$\leftarrow$`, `$\to$`, `$\rightarrow$`
  res = res.replace(/\$\s*(\\+)?Leftrightarrow\s*\$/g, '⇔');
  res = res.replace(/\$\s*(\\+)?Leftarrow\s*\$/g, '⇐');
  res = res.replace(/\$\s*(\\+)?Rightarrow\s*\$/g, '⇒');
  res = res.replace(/\$\s*(\\+)?leftrightarrow\s*\$/g, '↔');
  res = res.replace(/\$\s*(\\+)?leftarrow\s*\$/g, '←');
  res = res.replace(/\$\s*(\\+)?rightarrow\s*\$/g, '→');
  res = res.replace(/\$\s*(\\+)?to\s*\$/g, '→');
  res = res.replace(/\$\s*(\\+)?gets\s*\$/g, '←');
  res = res.replace(/\$\s*(\\+)?uparrow\s*\$/gi, '↑');
  res = res.replace(/\$\s*(\\+)?downarrow\s*\$/gi, '↓');

  // 3. Raw slash arrow commands: `\leftarrow`, `\rightarrow`, `\leftrightarrow`
  res = res.replace(/(\\+)?Leftrightarrow\b/g, '⇔');
  res = res.replace(/(\\+)?Leftarrow\b/g, '⇐');
  res = res.replace(/(\\+)?Rightarrow\b/g, '⇒');
  res = res.replace(/(\\+)?leftrightarrow\b/g, '↔');
  res = res.replace(/(\\+)?leftarrow\b/g, '←');
  res = res.replace(/(\\+)?rightarrow\b/g, '→');
  res = res.replace(/(\\+)?to\b/g, '→');
  res = res.replace(/(\\+)?gets\b/g, '←');
  res = res.replace(/(\\+)?uparrow\b/gi, '↑');
  res = res.replace(/(\\+)?downarrow\b/gi, '↓');

  // 4. Common mathematical relations & operators
  res = res.replace(/\$\s*\\leq?\s*\$|\\leq?\b/g, '≤');
  res = res.replace(/\$\s*\\geq?\s*\$|\\geq?\b/g, '≥');
  res = res.replace(/\$\s*\\neq?\s*\$|\\neq?\b/g, '≠');
  res = res.replace(/\$\s*\\approx\s*\$|\\approx\b/g, '≈');
  res = res.replace(/\$\s*\\times\s*\$|\\times\b/g, '×');
  res = res.replace(/\$\s*\\pm\s*\$|\\pm\b/g, '±');
  res = res.replace(/\$\s*\\div\s*\$|\\div\b/g, '÷');
  res = res.replace(/\$\s*\\infty\s*\$|\\infty\b/g, '∞');
  res = res.replace(/\$\s*\\cdot\s*\$|\\cdot\b/g, '·');

  // 5. Greek letters frequently found in academic notes
  const greekMap = {
    '\\alpha': 'α',
    '\\beta': 'β',
    '\\gamma': 'γ',
    '\\delta': 'δ',
    '\\Delta': 'Δ',
    '\\epsilon': 'ε',
    '\\theta': 'θ',
    '\\lambda': 'λ',
    '\\mu': 'μ',
    '\\pi': 'π',
    '\\sigma': 'σ',
    '\\Sigma': 'Σ',
    '\\omega': 'ω',
    '\\Omega': 'Ω'
  };

  for (const [slashCmd, symbol] of Object.entries(greekMap)) {
    const dollarRegex = new RegExp(`\\$\\s*\\${slashCmd}\\s*\\$`, 'gi');
    res = res.replace(dollarRegex, symbol);
    const bareRegex = new RegExp(`\\${slashCmd}\\b`, 'gi');
    res = res.replace(bareRegex, symbol);
  }

  // 6. Clean any remaining lone dollar wrappers around single characters like `$x$`
  res = res.replace(/\$\s*([a-zA-Z0-9α-ωΑ-Ω←→↔⇐⇒↑↓≤≥≠≈±×÷·])\s*\$/g, '$1');

  return res;
}

