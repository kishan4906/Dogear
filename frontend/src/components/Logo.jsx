// The Dogear open-book mark. `onDark` uses white pages for dark backgrounds.
export default function Logo({ size = 26, onDark = false }) {
  const left = onDark ? '#fff' : '#4f46e5';
  const right = onDark ? '#dfe2f7' : '#8b91f0';
  const flap = onDark ? '#a5acf2' : '#c4c9f6';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M2 8c5-2.4 9-2 14 1.2V27C11 24 7 23.6 2 26z" fill={left} />
      <path d="M30 8c-5-2.4-9-2-14 1.2V27c5-3 9-3.4 14-1z" fill={right} />
      <path d="M30 8v6l-5.5-5.6z" fill={flap} />
    </svg>
  );
}
