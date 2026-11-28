// Shuffle / Cut icons for the reading table: little gold-edged tarot cards that move.
// Shuffle: two cards cross over each other (riffle) with a star between them.
// Cut: a deck split by a crescent-moon blade, the top half lifting away.
// Animations play on hover / focus and while `active` (see .tr-ico-* in tarot.css).

export function ShuffleIcon({ active = false }: { active?: boolean }) {
  return (
    <svg className={`tr-ico tr-ico-shuffle${active ? " tr-ico-on" : ""}`} viewBox="0 0 40 32" width="34" height="27" aria-hidden="true">
      <defs>
        <linearGradient id="trIcoBack" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4b2490" />
          <stop offset="1" stopColor="#1a0d33" />
        </linearGradient>
      </defs>
      <g className="tr-ico-cardA">
        <rect x="6" y="6" width="13" height="20" rx="2.2" fill="url(#trIcoBack)" stroke="#f5c242" strokeWidth="1.4" />
        <circle cx="12.5" cy="16" r="3" fill="none" stroke="#f5c242" strokeWidth="0.9" opacity="0.8" />
      </g>
      <g className="tr-ico-cardB">
        <rect x="21" y="6" width="13" height="20" rx="2.2" fill="url(#trIcoBack)" stroke="#c9a7ff" strokeWidth="1.4" />
        <path d="M27.5 12.5l1 2.3 2.4.2-1.8 1.6.6 2.4-2.2-1.3-2.2 1.3.6-2.4-1.8-1.6 2.4-.2z" fill="#c9a7ff" />
      </g>
      <path className="tr-ico-arc" d="M9 4.5 Q20 -1.5 31 4.5" fill="none" stroke="#f5c242" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="2 2.6" />
      <path className="tr-ico-arc" d="M31 27.5 Q20 33.5 9 27.5" fill="none" stroke="#c9a7ff" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="2 2.6" />
      <path className="tr-ico-spark" d="M20 13.2l.9 2 2 .8-2 .8-.9 2-.9-2-2-.8 2-.8z" fill="#fff6d8" />
    </svg>
  );
}

export function CutIcon({ active = false }: { active?: boolean }) {
  return (
    <svg className={`tr-ico tr-ico-cut${active ? " tr-ico-on" : ""}`} viewBox="0 0 40 32" width="34" height="27" aria-hidden="true">
      {/* bottom half of the deck */}
      <g className="tr-ico-low">
        <rect x="9" y="20" width="22" height="3" rx="1.2" fill="#2a1650" stroke="#c9a7ff" strokeWidth="1" />
        <rect x="9" y="24" width="22" height="3" rx="1.2" fill="#2a1650" stroke="#c9a7ff" strokeWidth="1" />
      </g>
      {/* top half, lifts and slides away */}
      <g className="tr-ico-top">
        <rect x="9" y="6" width="22" height="3" rx="1.2" fill="#3d1f78" stroke="#f5c242" strokeWidth="1" />
        <rect x="9" y="10" width="22" height="3" rx="1.2" fill="#3d1f78" stroke="#f5c242" strokeWidth="1" />
      </g>
      {/* crescent-moon blade sweeping through the gap */}
      <g className="tr-ico-blade">
        <path d="M3 16.5 Q20 11 37 16.5 Q20 14.6 3 16.5z" fill="#f5c242" />
        <circle cx="37" cy="16.5" r="1.4" fill="#fff6d8" />
      </g>
      <path className="tr-ico-spark" d="M6 8l.7 1.5 1.5.7-1.5.7L6 12.4l-.7-1.5-1.5-.7 1.5-.7z" fill="#fff6d8" />
    </svg>
  );
}
