/** La «F» de FarmaControl: dos cintas curvas con degradado verde. */
export default function LogoF() {
  return (
    <svg height="100%" width="100%" viewBox="0 0 80 100" aria-hidden="true" style={{ display: 'block', flex: 'none', filter: 'drop-shadow(0 6px 18px rgba(46,230,184,.45))' }}>
      <defs>
        <linearGradient id="lf-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5BF2CC" />
          <stop offset="1" stopColor="#0FA27F" />
        </linearGradient>
        <linearGradient id="lf-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2FE0B0" />
          <stop offset="1" stopColor="#0B7F66" />
        </linearGradient>
      </defs>
      <path d="M6 6 H70 Q78 6 74 13 Q66 27 46 29 H24 V84 Q24 94 12 98 Q4 94 6 82 Z" fill="url(#lf-a)" />
      <path d="M24 44 H60 Q68 44 64 51 Q58 62 42 64 H24 Z" fill="url(#lf-b)" opacity=".95" />
    </svg>
  )
}
