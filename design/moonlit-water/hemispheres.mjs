// Small vector marks drawn on the same 28-unit grid as the phase thumbnails.
// Only the selected pair is rendered into the Blog menu by Astro.
const ivory = '#f0eee2';
const blue = '#abcdf5';
const steel = '#718ba9';
const shade = '#405774';

function earth(north) {
  // Register the two halves separately so the land stays upright in either view.
  const ocean = ['#263e5c', '#6497c9'];
  const land = ['#617994', '#f1efde'];
  const coast = ['#465f7c', '#bad5dd'];
  const n = Number(north);
  const s = 1 - n;
  const dome = 'M10 2H18V3H20V4H22V5H23V6H24V8H25V10H26V14H2V10H3V8H4V6H5V5H6V4H8V3H10Z';
  return `
    <g shape-rendering="crispEdges">
      <path fill="${ocean[n]}" d="${dome}"/>
      <path fill="${ocean[s]}" d="${dome}" transform="translate(0 28) scale(1 -1)"/>
      <path fill="${land[n]}" d="M10 2H15V3H14V5H13V6H11V4H9V3H10Z
        M4 7H6V5H9V6H10V8H8V9H7V11H6V12H5V10H4V9H3V8H4Z
        M18 3H20V4H22V5H23V6H24V8H25V10H26V12H24V11H23V10H21V12H20V10H19V9H17V8H15V7H17V5H18Z
        M15 9H18V10H19V11H20V13H22V14H13V11H14V10H15Z"/>
      <path fill="${coast[n]}" d="M4 9H5V10H4ZM6 11H7V12H9V13H10V14H8V13H6ZM14 6H15V7H14ZM15 8H17V9H15ZM20 11H21V12H20ZM22 13H24V14H22Z"/>
      <path fill="${land[s]}" d="M8 14H11V15H13V18H12V20H11V21H10V23H9V22H8V19H7V17H6V15H8Z
        M14 14H21V15H20V17H19V19H18V20H16V17H15V15H14Z
        M23 17H25V18H24V20H22V18H23ZM11 24H14V23H17V24H20V25H18V26H10V25H11Z"/>
      <path fill="${coast[s]}" d="M7 14H8V15H7ZM10 21H11V22H10ZM16 20H17V21H16ZM20 17H21V19H20ZM8 24H10V25H8ZM12 23H14V24H12Z"/>
      <path fill="#101c32" d="M2 13H26V15H2Z"/>
      <path fill="${blue}" d="M0 13H5V15H0ZM23 13H28V15H23Z"/>
    </g>`;
}

const marks = {
  dome: `
    <g fill="none" stroke="${blue}" stroke-width="1.15">
      <path fill="#355479" d="M2 15a12 12 0 0 1 24 0Q14 21 2 15Z"/>
      <path d="M8 17C7 10 10 3 14 3S21 10 20 17M14 3V18M4 8.5Q14 13.5 24 8.5"/>
      <ellipse cx="14" cy="15" rx="12" ry="3" stroke="${ivory}"/>
      <path stroke="${steel}" stroke-dasharray="1 3" d="M3 19Q14 31 25 19"/>
    </g>`,
  star: `
    <path fill="${ivory}" d="M14 1.2C14.9 6.3 15.8 7.1 21 8C15.8 9 14.9 10 14 15C13.1 10 12.2 9 7 8C12.2 7.1 13.1 6.3 14 1.2Z"/>
    <g stroke-width="1.45" fill="none">
      <path stroke="${blue}" d="M1.5 20Q14 13 26.5 20"/>
      <path stroke="${steel}" d="M5.5 22H10M12.5 22H22.5"/>
      <path stroke="${shade}" d="M10.5 25H17.5"/>
    </g>`,
  compass: `
    <g fill="none" stroke-width="1.25">
      <path stroke="${steel}" d="M9.8 3.8a11 11 0 0 0 0 20.4M18.2 3.8a11 11 0 0 1 0 20.4"/>
      <path stroke="${blue}" d="M1.5 14H6M22 14H26.5"/>
    </g>
    <path fill="${shade}" d="M9 14H19L14 27Z"/>
    <path fill="${ivory}" d="M9 14L14 1L19 14Z"/>
    <path fill="${blue}" d="M14 1L19 14H14Z"/>
    <circle cx="14" cy="14" r="2.25" fill="#0c1322" stroke="${blue}"/>`,
  tide: `
    <g stroke-width="1.8">
      <path stroke="${ivory}" d="M10 3.5H18M6.5 6.5H14M16.5 6.5H21.5M4 9.5H10M12.5 9.5H24"/>
      <path stroke="${blue}" d="M3 12.5H17.5M20 12.5H25"/>
      <path stroke="${steel}" d="M1 15.5H27"/>
      <path stroke="${shade}" d="M5 18.5H9M12.5 18.5H23M7 21.5H16M18.5 21.5H21M11 24.5H17"/>
    </g>`,
  orbit: `
    <circle cx="14" cy="14" r="9.4" fill="#243753" stroke="${steel}" stroke-width="1.25"/>
    <path fill="none" stroke="${blue}" stroke-width="1.35" d="M22.5 9.6C27.9 9 29.3 12 15 16.2S-1.9 16 5 12.8"/>
    <path fill="none" stroke="${steel}" stroke-width="1.1" d="M15.8 20.2L17.6 26"/>
    <circle cx="11.5" cy="6.3" r="4.15" fill="${ivory}" stroke="#101b2c" stroke-width="1.4"/>`,
};

/** @param {'earth' | keyof typeof marks} style @param {'north' | 'south'} side */
export function hemisphereIcon(style, side) {
  const north = side === 'north';
  const body = style === 'earth' ? earth(north) : marks[style];
  const transform = !north && style !== 'earth' ? ' transform="rotate(180 14 14)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g${transform}>${body}</g></svg>`;
}
