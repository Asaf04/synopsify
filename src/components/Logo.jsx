import '../styles/logo.css';

/**
 * Brand mark: a tiny collation table. Three witnesses (rows) of three words (columns), set right-aligned
 * like Hebrew so the columns line up on their right edge. One word is a variant (accent) and one is absent
 * (a hairline dash), exactly the two states the synopsis table is about.
 * Geometry sits on a 3-unit grid of the 48-unit viewBox, so it is pixel-crisp at 16, 32 and 48 px.
 * Colours come from theme tokens via logo.css. Decorative by default; pass `title` to label it.
 */
export default function Logo({ title, className = '', ...rest }) {
  const labelled = Boolean(title);
  return (
    <svg viewBox="0 0 48 48" className={`logo-mark ${className}`.trim()}
         {...(labelled ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
         focusable="false" {...rest}>
      <g className="logo-ink">
        <rect x="30" y="9" width="12" height="6" rx="1.5" />
        <rect x="18" y="9" width="9" height="6" rx="1.5" />
        <rect x="6" y="9" width="9" height="6" rx="1.5" />
        <rect x="33" y="21" width="9" height="6" rx="1.5" />
        <rect x="9" y="21" width="6" height="6" rx="1.5" />
        <rect x="30" y="33" width="12" height="6" rx="1.5" />
        <rect x="6" y="33" width="9" height="6" rx="1.5" />
      </g>
      <rect className="logo-accent" x="18" y="21" width="9" height="6" rx="1.5" />
      <rect className="logo-absent" x="20" y="35" width="7" height="2" rx="1" />
    </svg>
  );
}
