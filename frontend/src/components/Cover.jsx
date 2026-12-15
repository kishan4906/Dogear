import { prettyTitle } from '../lib/format';

// PDFs have no cover image, so each book gets a generated cover whose colour comes from its title.
const PALETTE = [
  ['#4f46e5', '#3730a3'],
  ['#0f766e', '#115e59'],
  ['#b45309', '#92400e'],
  ['#be185d', '#9d174d'],
  ['#1d4ed8', '#1e3a8a'],
  ['#6d28d9', '#5b21b6'],
  ['#15803d', '#166534'],
  ['#b91c1c', '#991b1b'],
];

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export default function Cover({ title, compact = false }) {
  const [from, to] = PALETTE[hash(title) % PALETTE.length];
  return (
    <div className={`dg-cover${compact ? ' compact' : ''}`} style={{ background: `linear-gradient(160deg, ${from}, ${to})` }} aria-hidden="true">
      {!compact && <span className="dg-cover-title">{prettyTitle(title)}</span>}
    </div>
  );
}
