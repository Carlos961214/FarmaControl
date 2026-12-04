/** Marca original de FarmaControl (la del ícono de la app), escalable al tamaño de su contenedor. */
export default function LogoF() {
  const id = 'lf-g'
  return (
    <svg width="100%" height="100%" viewBox="0 0 64 64" aria-hidden="true" style={{ display: 'block', filter: 'drop-shadow(0 8px 22px rgba(46,230,184,.35))' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5FE0B4" />
          <stop offset=".55" stopColor="#1E9C7A" />
          <stop offset="1" stopColor="#2C6DB0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#14323A" stroke="#2F5560" strokeWidth="1.5" />
      <g transform="translate(6.4 6.4) scale(.8)">
        <path d="M12 16a6 6 0 0 1 6-6h18v11H23v9h11v11H23v7a6 6 0 0 1-11 0z" fill={`url(#${id})`} />
        <rect className="pix" x="39" y="10" width="7" height="7" rx="1.8" fill={`url(#${id})`} />
        <rect className="pix" x="49" y="10" width="5" height="5" rx="1.4" fill="#6EE7C0" opacity=".9" />
        <rect className="pix" x="39" y="19" width="4" height="4" rx="1.2" fill="#6EE7C0" opacity=".6" />
        <rect className="pix" x="57" y="12" width="3" height="3" rx=".8" fill="#6EE7C0" opacity=".6" />
        <rect className="pix" x="37" y="30" width="6" height="6" rx="1.6" fill={`url(#${id})`} />
        <rect className="pix" x="46" y="31" width="4" height="4" rx="1.2" fill="#6EE7C0" opacity=".8" />
        <rect className="pix" x="53" y="32" width="3" height="3" rx=".8" fill="#6EE7C0" opacity=".5" />
      </g>
    </svg>
  )
}
