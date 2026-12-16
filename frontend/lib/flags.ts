// Inline SVG flags keyed by lowercase ISO 3166-1 alpha-2 codes.
// Bundled locally so the app stays offline and renders on Windows too.
const FLAGS: Record<string, string> = {
  bw: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Botswana flag">
      <rect width="60" height="40" fill="#75aadb"/>
      <rect y="14.5" width="60" height="11" fill="#ffffff"/>
      <rect y="17" width="60" height="6" fill="#000000"/>
    </svg>`,
  tz: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Tanzania flag">
      <rect width="60" height="40" fill="#1eb53a"/>
      <polygon points="60,0 60,40 0,40" fill="#00a3dd"/>
      <line x1="0" y1="40" x2="60" y2="0" stroke="#fcd116" stroke-width="16"/>
      <line x1="0" y1="40" x2="60" y2="0" stroke="#000000" stroke-width="10"/>
    </svg>`,
  ls: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Lesotho flag">
      <rect width="60" height="40" fill="#00247d"/>
      <rect y="13.3" width="60" height="13.4" fill="#ffffff"/>
      <rect y="26.7" width="60" height="13.3" fill="#009543"/>
      <path d="M23 26.5 L37 26.5 L34 19 L30 15.5 L26 19 Z" fill="#000000"/>
      <rect x="21" y="26.5" width="18" height="1.6" rx="0.8" fill="#000000"/>
    </svg>`,
  us: `
    <svg viewBox="0 0 60 40" role="img" aria-label="United States flag">
      <rect width="60" height="40" fill="#ffffff"/>
      <g fill="#b22234">
        <rect width="60" height="3.08"/>
        <rect y="6.15" width="60" height="3.08"/>
        <rect y="12.31" width="60" height="3.08"/>
        <rect y="18.46" width="60" height="3.08"/>
        <rect y="24.62" width="60" height="3.08"/>
        <rect y="30.77" width="60" height="3.08"/>
        <rect y="36.92" width="60" height="3.08"/>
      </g>
      <rect width="26" height="21.54" fill="#3c3b6e"/>
      <g fill="#ffffff">
        <circle cx="4" cy="4" r="1.1"/><circle cx="9" cy="4" r="1.1"/><circle cx="14" cy="4" r="1.1"/><circle cx="19" cy="4" r="1.1"/><circle cx="23" cy="4" r="1.1"/>
        <circle cx="6.5" cy="7.5" r="1.1"/><circle cx="11.5" cy="7.5" r="1.1"/><circle cx="16.5" cy="7.5" r="1.1"/><circle cx="21.5" cy="7.5" r="1.1"/>
        <circle cx="4" cy="11" r="1.1"/><circle cx="9" cy="11" r="1.1"/><circle cx="14" cy="11" r="1.1"/><circle cx="19" cy="11" r="1.1"/><circle cx="23" cy="11" r="1.1"/>
        <circle cx="6.5" cy="14.5" r="1.1"/><circle cx="11.5" cy="14.5" r="1.1"/><circle cx="16.5" cy="14.5" r="1.1"/><circle cx="21.5" cy="14.5" r="1.1"/>
        <circle cx="4" cy="18" r="1.1"/><circle cx="9" cy="18" r="1.1"/><circle cx="14" cy="18" r="1.1"/><circle cx="19" cy="18" r="1.1"/><circle cx="23" cy="18" r="1.1"/>
      </g>
    </svg>`,
  ng: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Nigeria flag">
      <rect width="20" height="40" fill="#008751"/>
      <rect x="20" width="20" height="40" fill="#ffffff"/>
      <rect x="40" width="20" height="40" fill="#008751"/>
    </svg>`,
  sn: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Senegal flag">
      <rect width="20" height="40" fill="#00853f"/>
      <rect x="20" width="20" height="40" fill="#fdef42"/>
      <rect x="40" width="20" height="40" fill="#e31b23"/>
      <polygon points="30,12 32.2,18.3 38.8,18.3 33.5,22.2 35.5,28.5 30,24.8 24.5,28.5 26.5,22.2 21.2,18.3 27.8,18.3" fill="#00853f"/>
    </svg>`,
  nl: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Netherlands flag">
      <rect width="60" height="13.4" fill="#ae1c28"/>
      <rect y="13.3" width="60" height="13.4" fill="#ffffff"/>
      <rect y="26.7" width="60" height="13.3" fill="#21468b"/>
    </svg>`,
  ke: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Kenya flag">
      <rect width="60" height="40" fill="#000000"/>
      <rect y="12" width="60" height="5" fill="#ffffff"/>
      <rect y="16" width="60" height="8" fill="#bb0000"/>
      <rect y="23" width="60" height="5" fill="#ffffff"/>
      <rect y="27" width="60" height="13" fill="#006600"/>
      <ellipse cx="30" cy="20" rx="5" ry="8" fill="#bb0000" stroke="#ffffff" stroke-width="1.2"/>
    </svg>`,
  za: `
    <svg viewBox="0 0 60 40" role="img" aria-label="South Africa flag">
      <rect width="60" height="20" fill="#de3831"/>
      <rect y="20" width="60" height="20" fill="#002395"/>
      <polygon points="0,0 27,20 0,40" fill="#007a4d"/>
      <polyline points="0,3 24,20 0,37" fill="none" stroke="#ffffff" stroke-width="5"/>
      <line x1="0" y1="20" x2="34" y2="20" stroke="#ffffff" stroke-width="12"/>
      <line x1="0" y1="20" x2="32" y2="20" stroke="#007a4d" stroke-width="8"/>
      <line x1="28" y1="0" x2="44" y2="20" stroke="#ffffff" stroke-width="6"/>
      <line x1="28" y1="40" x2="44" y2="20" stroke="#ffffff" stroke-width="6"/>
    </svg>`,
  ug: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Uganda flag">
      <rect width="60" height="6.7" fill="#000000"/>
      <rect y="6.7" width="60" height="6.7" fill="#fcdc04"/>
      <rect y="13.3" width="60" height="6.7" fill="#d90000"/>
      <rect y="20" width="60" height="6.7" fill="#000000"/>
      <rect y="26.7" width="60" height="6.7" fill="#fcdc04"/>
      <rect y="33.3" width="60" height="6.7" fill="#d90000"/>
      <circle cx="30" cy="20" r="6" fill="#ffffff"/>
      <circle cx="30" cy="19" r="2.6" fill="#555555"/>
    </svg>`,
  gh: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Ghana flag">
      <rect width="60" height="13.3" fill="#ce1126"/>
      <rect y="13.3" width="60" height="13.4" fill="#fcd116"/>
      <rect y="26.7" width="60" height="13.3" fill="#006b3f"/>
      <polygon points="30,14 32.2,20 38.5,20 33.4,23.7 35.3,29.8 30,26.2 24.7,29.8 26.6,23.7 21.5,20 27.8,20" fill="#000000"/>
    </svg>`,
  et: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Ethiopia flag">
      <rect width="60" height="13.3" fill="#078930"/>
      <rect y="13.3" width="60" height="13.4" fill="#fcdd09"/>
      <rect y="26.7" width="60" height="13.3" fill="#da121a"/>
      <circle cx="30" cy="20" r="8" fill="#0f47af"/>
      <polygon points="30,14 32,19 37,19 33,22 34.5,27 30,24 25.5,27 27,22 23,19 28,19" fill="#fcdd09"/>
    </svg>`,
  tg: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Togo flag">
      <rect width="60" height="40" fill="#006a4e"/>
      <rect y="6.7" width="60" height="6.6" fill="#ffce00"/>
      <rect y="20" width="60" height="6.7" fill="#ffce00"/>
      <rect y="33.3" width="60" height="6.7" fill="#ffce00"/>
      <rect width="24" height="24" fill="#d21034"/>
      <polygon points="12,5 14,10 19,10 15,13 16.5,18 12,15 7.5,18 9,13 5,10 10,10" fill="#ffffff"/>
    </svg>`,
  cd: `
    <svg viewBox="0 0 60 40" role="img" aria-label="DR Congo flag">
      <rect width="60" height="40" fill="#007fff"/>
      <polygon points="0,40 0,28 34,0 60,0 60,12 26,40" fill="#f7d618"/>
      <polygon points="0,40 40,4 60,4 60,0 34,0 0,30" fill="#ce1021"/>
      <polygon points="12,8 13.8,12 18,12 14.7,14.6 15.9,18.7 12,16.2 8.1,18.7 9.3,14.6 6,12 10.2,12" fill="#f7d618"/>
    </svg>`,
  mg: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Madagascar flag">
      <rect width="20" height="40" fill="#ffffff"/>
      <rect x="20" width="40" height="20" fill="#fc3d32"/>
      <rect x="20" y="20" width="40" height="20" fill="#007e3a"/>
    </svg>`,
  zw: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Zimbabwe flag">
      <rect width="60" height="6.7" fill="#006400"/>
      <rect y="6.7" width="60" height="6.6" fill="#ffd200"/>
      <rect y="13.3" width="60" height="6.7" fill="#d40000"/>
      <rect y="20" width="60" height="6.7" fill="#000000"/>
      <rect y="26.7" width="60" height="6.6" fill="#d40000"/>
      <rect y="33.3" width="60" height="6.7" fill="#006400"/>
      <polygon points="0,0 26,20 0,40" fill="#ffffff"/>
      <polygon points="0,4 20,20 0,36" fill="#006400"/>
      <polygon points="12,14 13.5,18 17.5,18 14.3,20.3 15.5,24 12,21.8 8.5,24 9.7,20.3 6.5,18 10.5,18" fill="#d40000"/>
    </svg>`,
  mw: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Malawi flag">
      <rect width="60" height="13.3" fill="#000000"/>
      <rect y="13.3" width="60" height="13.4" fill="#ce1126"/>
      <rect y="26.7" width="60" height="13.3" fill="#339e35"/>
      <circle cx="30" cy="9" r="6" fill="#ce1126"/>
    </svg>`,
  zm: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Zambia flag">
      <rect width="60" height="40" fill="#198a00"/>
      <rect x="40" y="24" width="6.7" height="16" fill="#de2010"/>
      <rect x="46.7" y="24" width="6.7" height="16" fill="#000000"/>
      <rect x="53.3" y="24" width="6.7" height="16" fill="#ef7d00"/>
      <path d="M44 14c3-6 8-6 10-2-4-1-6 1-8 4z" fill="#ef7d00"/>
    </svg>`,
  ao: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Angola flag">
      <rect width="60" height="20" fill="#ce1126"/>
      <rect y="20" width="60" height="20" fill="#000000"/>
      <circle cx="30" cy="20" r="6" fill="none" stroke="#ffcb00" stroke-width="2"/>
      <path d="M27 23l6-6M33 23l-6-6" stroke="#ffcb00" stroke-width="2"/>
    </svg>`,
  sl: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Sierra Leone flag">
      <rect width="60" height="13.3" fill="#1eb53a"/>
      <rect y="13.3" width="60" height="13.4" fill="#ffffff"/>
      <rect y="26.7" width="60" height="13.3" fill="#0072c6"/>
    </svg>`,
  dz: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Algeria flag">
      <rect width="30" height="40" fill="#006233"/>
      <rect x="30" width="30" height="40" fill="#ffffff"/>
      <path d="M33 12a9 9 0 1 0 0 16 7 7 0 1 1 0-16z" fill="#d21034"/>
      <polygon points="35,17 37.2,20 40.5,20 37.8,22 38.8,25.2 36,23.2 33.2,25.2 34.2,22 31.5,20 34.8,20" fill="#d21034"/>
    </svg>`,
  ma: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Morocco flag">
      <rect width="60" height="40" fill="#c1272d"/>
      <polygon points="30,9 34,17 43,17 36,22 38.7,31 30,25.5 21.3,31 24,22 17,17 26,17" fill="none" stroke="#006233" stroke-width="2"/>
    </svg>`,
  eg: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Egypt flag">
      <rect width="60" height="13.3" fill="#ce1126"/>
      <rect y="13.3" width="60" height="13.4" fill="#ffffff"/>
      <rect y="26.7" width="60" height="13.3" fill="#000000"/>
      <circle cx="30" cy="20" r="4.5" fill="#c09300"/>
    </svg>`,
  tn: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Tunisia flag">
      <rect width="60" height="40" fill="#e70013"/>
      <circle cx="30" cy="20" r="10" fill="#ffffff"/>
      <circle cx="32" cy="20" r="7" fill="#e70013"/>
      <circle cx="34" cy="20" r="5" fill="#ffffff"/>
      <circle cx="36" cy="20" r="4" fill="#e70013"/>
      <polygon points="39,17 40.2,19.2 42.6,19.2 40.7,20.6 41.4,22.8 39.4,21.4 37.4,22.8 38.1,20.6 36.2,19.2 38.6,19.2" fill="#e70013"/>
    </svg>`,
  mz: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Mozambique flag">
      <rect width="60" height="13.3" fill="#009739"/>
      <rect y="13.3" width="60" height="3.4" fill="#ffffff"/>
      <rect y="16.7" width="60" height="6.6" fill="#000000"/>
      <rect y="23.3" width="60" height="3.4" fill="#ffffff"/>
      <rect y="26.7" width="60" height="13.3" fill="#ffd100"/>
      <polygon points="0,0 26,20 0,40" fill="#d21034"/>
      <polygon points="10,15 12.2,19 16.5,19 13,21.8 14.3,26 10,23.2 5.7,26 7,21.8 3.5,19 7.8,19" fill="#ffd100"/>
    </svg>`,
  sz: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Eswatini flag">
      <rect width="60" height="40" fill="#3e5eb9"/>
      <rect y="8" width="60" height="4" fill="#ffd900"/>
      <rect y="12" width="60" height="16" fill="#b10e2b"/>
      <rect y="28" width="60" height="4" fill="#ffd900"/>
      <ellipse cx="30" cy="20" rx="11" ry="5.5" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>
      <ellipse cx="30" cy="20" rx="8" ry="3" fill="#000000"/>
    </svg>`,
  rw: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Rwanda flag">
      <rect width="60" height="20" fill="#00a1de"/>
      <rect y="20" width="60" height="10" fill="#fad201"/>
      <rect y="30" width="60" height="10" fill="#20603d"/>
      <circle cx="44" cy="10" r="4" fill="#e5be01"/>
    </svg>`,
  bi: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Burundi flag">
      <rect width="60" height="20" fill="#ce1126"/>
      <rect y="20" width="60" height="20" fill="#1eb53a"/>
      <polygon points="0,0 30,20 0,40" fill="#ffffff"/>
      <polygon points="60,0 30,20 60,40" fill="#ffffff"/>
      <polygon points="0,0 26,20 0,40" fill="#1eb53a"/>
      <polygon points="60,0 34,20 60,40" fill="#ce1126"/>
      <circle cx="30" cy="20" r="7" fill="#ffffff"/>
      <polygon points="30,15 31.5,19 35.5,19 32.3,21.2 33.5,25 30,22.8 26.5,25 27.7,21.2 24.5,19 28.5,19" fill="#ce1126"/>
    </svg>`,
  ml: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Mali flag">
      <rect width="20" height="40" fill="#14b53a"/>
      <rect x="20" width="20" height="40" fill="#fcd116"/>
      <rect x="40" width="20" height="40" fill="#ce1126"/>
    </svg>`,
  bf: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Burkina Faso flag">
      <rect width="60" height="20" fill="#ef2b2d"/>
      <rect y="20" width="60" height="20" fill="#009e49"/>
      <polygon points="30,12 32.4,18 38.8,18 33.6,21.8 35.5,28 30,24.3 24.5,28 26.4,21.8 21.2,18 27.6,18" fill="#fcd116"/>
    </svg>`,
  bj: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Benin flag">
      <rect width="24" height="40" fill="#008751"/>
      <rect x="24" width="36" height="20" fill="#fcd116"/>
      <rect x="24" y="20" width="36" height="20" fill="#e8112d"/>
    </svg>`,
  cv: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Cape Verde flag">
      <rect width="60" height="40" fill="#003893"/>
      <rect y="16" width="60" height="3" fill="#ffffff"/>
      <rect y="21" width="60" height="3" fill="#ffffff"/>
      <rect y="19" width="60" height="2" fill="#cf2027"/>
      <circle cx="23" cy="20" r="8" fill="none" stroke="#f7d116" stroke-width="1.2" stroke-dasharray="2 2"/>
    </svg>`,
  cf: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Central African Republic flag">
      <rect width="60" height="10" fill="#003082"/>
      <rect y="10" width="60" height="10" fill="#ffffff"/>
      <rect y="20" width="60" height="10" fill="#289728"/>
      <rect y="30" width="60" height="10" fill="#ffce00"/>
      <rect x="24" width="12" height="40" fill="#d21034"/>
      <polygon points="10,5 11.5,8.5 15,8.5 12.2,10.7 13.3,14 10,12 6.7,14 7.8,10.7 5,8.5 8.5,8.5" fill="#ffce00"/>
    </svg>`,
  ss: `
    <svg viewBox="0 0 60 40" role="img" aria-label="South Sudan flag">
      <rect width="60" height="13.3" fill="#000000"/>
      <rect y="13.3" width="60" height="3.4" fill="#ffffff"/>
      <rect y="16.7" width="60" height="6.6" fill="#da121a"/>
      <rect y="23.3" width="60" height="3.4" fill="#ffffff"/>
      <rect y="26.7" width="60" height="13.3" fill="#078930"/>
      <polygon points="0,0 26,20 0,40" fill="#0f47af"/>
      <polygon points="8,15 10,19 14.5,19 11,21.8 12.3,26 8,23.2 3.7,26 5,21.8 1.5,19 6,19" fill="#fcdd09"/>
    </svg>`,
  ci: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Côte d'Ivoire flag">
      <rect width="20" height="40" fill="#f77f00"/>
      <rect x="20" width="20" height="40" fill="#ffffff"/>
      <rect x="40" width="20" height="40" fill="#009e60"/>
    </svg>`,
  so: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Somalia flag">
      <rect width="60" height="40" fill="#4189dd"/>
      <polygon points="30,10 32.8,17 40,17 34.2,21.3 36.5,28.5 30,24 23.5,28.5 25.8,21.3 20,17 27.2,17" fill="#ffffff"/>
    </svg>`,
  fallback: `
    <svg viewBox="0 0 60 40" role="img" aria-label="Country">
      <rect width="60" height="40" fill="#e5ece9"/>
      <circle cx="30" cy="20" r="11" fill="none" stroke="#006a55" stroke-width="2.5"/>
      <path d="M19 20h22M30 9c4 4 4 18 0 22M30 9c-4 4-4 18 0 22" fill="none" stroke="#006a55" stroke-width="2"/>
    </svg>`,
};

export function flagSvg(code: string | null | undefined): string {
  const key = String(code ?? "").toLowerCase();
  return FLAGS[key] ?? FLAGS.fallback;
}
