/**
 * Tailwind CSS configuration: which files to scan, the colour tokens, fonts and the 44 px touch-target size.
 * Processed through postcss.config.js; the generated styles are imported by src/index.css (@tailwind
 * base/components/utilities).
 * The colours are the JM Masala design system v4, Paprika (DESIGN_SYSTEM.md at the workspace root): a warm off-white ground,
 * white cards with a warm 1 px border, warm brown-grey text, paprika red as the one strong colour (main action, links, active
 * item), a white sidebar ("desk"), harvest gold for "still to fill in" values; Lato, Cormorant Garamond only for the wordmark.
 * The same values are CSS variables in src/index.css and hex values in src/lib/design-tokens.ts; keep the three identical.
 * Components use the token names, never raw hex.
 */

// Paprika scale (DESIGN_SYSTEM.md section 1). 600 is the brand colour, 700 hover, 800 pressed, 50 the light tint (active pill).
// The older names `brandgreen` and `accent` point at the same scale, so every screen written for v3 draws in paprika.
const paprika = { 50: '#FBEDE8', 100: '#F6D9D0', 200: '#EBC2B5', 300: '#D9826B', 400: '#C8614A', 500: '#BD4B33', 600: '#B5402A', 700: '#8E2F1D', 800: '#74261A', 900: '#5A1D13' };

// Harvest gold: "fill this in" values (blank rates), the warning tone.
const harvest = { 50: '#FBF5E3', 100: '#F6EBC8', 200: '#EBD8A0', 300: '#DCC274', 400: '#C9A84C', 500: '#B08E36', 600: '#7E6026', 700: '#5B4300', 800: '#4A3700', 900: '#3A2B00' };

// Warm neutrals (off-white to brown-grey). Also used to re-point Tailwind's slate / zinc / gray / stone / neutral so older screens follow.
const stone = { 50: '#FAF8F6', 100: '#F4F0EC', 200: '#ECE6E1', 300: '#E5DED8', 400: '#B8B0A8', 500: '#6B635C', 600: '#4E4741', 700: '#4A4436', 800: '#2B2622', 900: '#2B2622', 950: '#231F1C' };

// Ink scale used by the older class names brand-* / forest-* / brown-*: dark text, selected chips, hover surfaces.
const ink = { 50: '#F8F5F2', 100: '#F4F0EC', 200: '#ECE6E1', 300: '#E5DED8', 400: '#B8B0A8', 500: '#6B635C', 600: '#4E4741', 700: '#4E4741', 800: '#4A4436', 900: '#2B2622', 950: '#231F1C' };

// Status scales: only for status (success, warning, danger, info) and chart meaning, never decoration.
const success = { 50: '#DDEBD9', 100: '#DDEBD9', 200: '#C3DBBC', 500: '#2D5226', 600: '#2D5226', 700: '#2D5226', 800: '#22401D', 900: '#183014' };
const warning = { 50: '#F6EBC8', 100: '#F6EBC8', 200: '#EBD8A0', 500: '#7E6026', 600: '#7E6026', 700: '#5B4300', 800: '#5B4300', 900: '#3A2B00' };
const danger = { 50: '#F7E3DC', 100: '#F7E3DC', 200: '#EBC6B9', 500: '#7A2E1E', 600: '#7A2E1E', 700: '#7A2E1E', 800: '#5E2317', 900: '#441910' };
const info = { 50: '#DDEAF4', 100: '#DDEAF4', 200: '#BCD3E6', 500: '#1F4B6E', 600: '#1F4B6E', 700: '#1F4B6E', 800: '#173A56', 900: '#102A3F' };
const purple = { 50: '#E6DDF3', 100: '#E6DDF3', 200: '#D2C3EA', 500: '#4B2E74', 600: '#4B2E74', 700: '#4B2E74', 800: '#3A2359', 900: '#2A1941' };
const amber = { 50: '#F9E1C9', 100: '#F9E1C9', 200: '#F0C79E', 500: '#7A3E00', 600: '#7A3E00', 700: '#7A3E00', 800: '#5E3000', 900: '#432200' };

export default {
  // Files Tailwind scans for class names; classes not found in these files are removed from the final CSS.
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ---- design-system names ----
        bg: '#FAF8F6',
        surface: { DEFAULT: '#FFFFFF', muted: '#F4F0EC', hover: '#F8F5F2' },
        // line = card borders, line-soft = dividers inside cards, line-strong = table header rule, line-input = text-field borders
        line: { DEFAULT: '#ECE6E1', soft: '#F1ECE8', strong: '#E5DED8', input: '#D8CFC7' },
        paprika: { DEFAULT: paprika[600], ...paprika },
        brandgreen: { DEFAULT: paprika[600], ...paprika },
        harvest: { DEFAULT: harvest[400], ...harvest },
        // the white sidebar and its text: raised = the Assistant note and search box, hover = the paprika tint behind hovered
        // and active items, text = item labels, muted = group labels and icons
        desk: { DEFAULT: '#FFFFFF', raised: '#F4F0EC', hover: '#FBEDE8', text: '#4E4741', soft: '#4E4741', muted: '#6B635C' },
        success: { DEFAULT: '#2D5226', ink: '#2D5226', bg: '#DDEBD9' },
        warning: { DEFAULT: '#7E6026', ink: '#5B4300', bg: '#F6EBC8' },
        danger: { DEFAULT: '#7A2E1E', ink: '#7A2E1E', bg: '#F7E3DC' },
        info: { DEFAULT: '#1F4B6E', ink: '#1F4B6E', bg: '#DDEAF4' },
        // stage tints used by the pipeline strip: PI sent (amber) and paid (purple)
        pi: { DEFAULT: '#7A3E00', ink: '#7A3E00', bg: '#F9E1C9' },
        paid: { DEFAULT: '#4B2E74', ink: '#4B2E74', bg: '#E6DDF3' },
        // ink: text colours (ink, ink-secondary, ink-muted, ink-placeholder); `fg` is the older name for the same four
        ink: { DEFAULT: '#2B2622', secondary: '#4E4741', muted: '#6B635C', placeholder: '#7A726B' },
        fg: { DEFAULT: '#2B2622', secondary: '#4E4741', muted: '#6B635C', placeholder: '#7A726B' },
        // light text on a paprika background (phone header date line)
        onpaprika: { DEFAULT: '#FFFFFF', soft: '#F6D9D0' },
        // the "JM MASALA" wordmark colour beside the logo on white (canvas sidebar)
        wordmark: '#58391A',

        // ---- older names used by existing screens, mapped onto the same tokens ----
        brand: { DEFAULT: '#2B2622', hover: '#4E4741', pressed: '#2B2622', ...ink },
        forest: ink,
        // accent = paprika (highlights, focus); gold = harvest gold; accent-ink is the small label colour = ink-muted
        accent: { DEFAULT: paprika[600], 50: paprika[50], 100: paprika[100], 300: paprika[300], ink: '#6B635C', strong: paprika[600] },
        gold: { 50: harvest[50], 100: harvest[100], 200: harvest[200], 300: harvest[300], 400: harvest[400], 500: harvest[600], 600: harvest[700], 700: harvest[700] },
        crm: {
          navy: 'rgb(var(--brand-navy-rgb) / <alpha-value>)',
          ink: 'rgb(var(--brand-ink-rgb) / <alpha-value>)',
          blue: 'rgb(var(--brand-blue-rgb) / <alpha-value>)',
          green: 'rgb(var(--brand-green-rgb) / <alpha-value>)',
        },
        cream: { 50: '#FFFFFF', 100: '#F4F0EC', 200: '#ECE6E1' },
        sage: { 50: '#FAF8F6' },
        wood: { 800: '#2B2622', 600: '#4E4741' },
        brown: ink,

        // ---- Tailwind palettes re-pointed to the tokens (warm greys, status colours) ----
        slate: stone, zinc: stone, gray: stone, stone, neutral: stone,
        emerald: success, green: success, teal: success,
        amber: warning, yellow: warning, orange: amber,
        red: danger, rose: danger,
        blue: info, sky: info, indigo: info, cyan: info,
        violet: purple, purple,
      },
      // Lato for everything in the UI, with Noto Sans Devanagari / Gujarati as fallbacks so ₹ and Hindi or Gujarati product names
      // (जीरा) render. Cormorant Garamond (font-display) only for the "JM MASALA" wordmark (and the in-app quotation preview).
      // The Google Fonts are loaded in src/index.css.
      fontFamily: {
        sans: ['Lato', 'Noto Sans Devanagari', 'Noto Sans Gujarati', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Cormorant Garamond', 'Georgia', 'serif'],
        serif: ['Cormorant Garamond', 'Georgia', 'serif'],
      },
      // Cards are flat (border only, as in the canvas); pop is for menus, dialogs and sheets.
      boxShadow: {
        card: 'none',
        pop: '0 10px 30px rgba(43,38,34,.12), 0 2px 6px rgba(43,38,34,.06)',
      },
      // Custom size `tap` = 44 px, the minimum touch target on every screen size (owner's UI rules, 22 Dec 2026). Used as
      // min-h-tap / min-w-tap and by the .tap class in src/index.css.
      minHeight: { tap: '44px' },
      minWidth: { tap: '44px' },
    },
  },
  // No Tailwind plugins used.
  plugins: [],
};
