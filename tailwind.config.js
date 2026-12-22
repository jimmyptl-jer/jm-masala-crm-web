/**
 * Tailwind CSS configuration: which files to scan, the colour tokens, fonts and the 44 px touch-target size.
 * Processed through postcss.config.js; the generated styles are imported by src/index.css (@tailwind
 * base/components/utilities).
 * The colours are the JM Masala design system v3, Trade Desk (DESIGN_SYSTEM.md at the workspace root): cream surfaces,
 * warm olive-grey text, forest green as the brand colour, a dark green sidebar ("desk") and harvest gold as the one accent.
 * The same values are CSS variables in src/index.css and hex values in src/lib/design-tokens.ts; keep the three identical.
 * Components use the token names, never raw hex.
 */

// Forest green scale (DESIGN_SYSTEM.md section 1). The older name `paprika` points at the same scale, so screens written
// for v2 (bg-paprika, text-paprika-700 ...) now draw in forest green.
const forest = { 50: '#EEF3EC', 100: '#DDEBD9', 200: '#C9D4C5', 300: '#A9B8A4', 400: '#8FAE6B', 500: '#4A6741', 600: '#203D2D', 700: '#2C4A38', 800: '#1A2E1A', 900: '#132213' };

// Harvest gold: the count badge in the sidebar, "fill this in" fields, the warning tone.
const harvest = { 50: '#FBF5E3', 100: '#F6EBC8', 200: '#EBD8A0', 300: '#DCC274', 400: '#C9A84C', 500: '#B08E36', 600: '#7E6026', 700: '#5B4300', 800: '#4A3700', 900: '#3A2B00' };

// Warm neutrals (cream to olive-grey). Also used to re-point Tailwind's slate / zinc / gray / stone / neutral so older screens follow.
const stone = { 50: '#F7F4EC', 100: '#EFEBE0', 200: '#E4DDCC', 300: '#D8D0BD', 400: '#A39E8F', 500: '#5E6658', 600: '#4F564A', 700: '#3A3B36', 800: '#2F302C', 900: '#292B27', 950: '#1A1B18' };

// Ink scale used by the older class names brand-* / forest-* / ink: dark text, selected chips, hover surfaces.
const ink = { 50: '#F1EDE2', 100: '#EFEBE0', 200: '#E4DDCC', 300: '#D8D0BD', 400: '#A39E8F', 500: '#5E6658', 600: '#3A3B36', 700: '#3A3B36', 800: '#2F302C', 900: '#292B27', 950: '#292B27' };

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
        bg: '#F4F1EA',
        surface: { DEFAULT: '#FDFBF7', muted: '#EFEBE0', hover: '#F1EDE2' },
        line: { DEFAULT: '#E4DDCC', soft: '#ECE6D8', strong: '#D8D0BD' },
        brandgreen: { DEFAULT: forest[600], ...forest },
        paprika: { DEFAULT: forest[600], ...forest },
        harvest: { DEFAULT: harvest[400], ...harvest },
        // the dark green sidebar and its text
        desk: { DEFAULT: '#1A2E1A', raised: '#203D2D', hover: '#2C4A38', text: '#D9E2D6', soft: '#C9D4C5', muted: '#A9B8A4' },
        success: { DEFAULT: '#2D5226', ink: '#2D5226', bg: '#DDEBD9' },
        warning: { DEFAULT: '#7E6026', ink: '#5B4300', bg: '#F6EBC8' },
        danger: { DEFAULT: '#7A2E1E', ink: '#7A2E1E', bg: '#F7E3DC' },
        info: { DEFAULT: '#1F4B6E', ink: '#1F4B6E', bg: '#DDEAF4' },
        // stage tints used by the pipeline strip: PI sent (amber) and paid (purple)
        pi: { DEFAULT: '#7A3E00', ink: '#7A3E00', bg: '#F9E1C9' },
        paid: { DEFAULT: '#4B2E74', ink: '#4B2E74', bg: '#E6DDF3' },
        // ink: text colours (ink, ink-secondary, ink-muted, ink-placeholder); `fg` is the older name for the same four
        ink: { DEFAULT: '#292B27', secondary: '#3A3B36', muted: '#5E6658', placeholder: '#8C9087' },
        fg: { DEFAULT: '#292B27', secondary: '#3A3B36', muted: '#5E6658', placeholder: '#8C9087' },

        // ---- older names used by existing screens, mapped onto the same tokens ----
        brand: { DEFAULT: '#292B27', hover: '#3A3B36', pressed: '#292B27', ...ink },
        forest: ink,
        // accent = forest green (highlights, focus, hero numbers); gold = harvest gold; accent-ink is the small label colour = ink-muted
        accent: { DEFAULT: forest[600], 50: forest[50], 100: forest[100], 300: forest[300], ink: '#5E6658', strong: forest[600] },
        gold: { 50: harvest[50], 100: harvest[100], 200: harvest[200], 300: harvest[300], 400: harvest[400], 500: harvest[600], 600: harvest[700], 700: harvest[700] },
        crm: {
          navy: 'rgb(var(--brand-navy-rgb) / <alpha-value>)',
          ink: 'rgb(var(--brand-ink-rgb) / <alpha-value>)',
          blue: 'rgb(var(--brand-blue-rgb) / <alpha-value>)',
          green: 'rgb(var(--brand-green-rgb) / <alpha-value>)',
        },
        cream: { 50: '#FDFBF7', 100: '#EFEBE0', 200: '#E4DDCC' },
        sage: { 50: '#F7F4EC' },
        wood: { 800: '#292B27', 600: '#3A3B36' },
        brown: ink,

        // ---- Tailwind palettes re-pointed to the tokens (warm greys, status colours) ----
        slate: stone, zinc: stone, gray: stone, stone, neutral: stone,
        emerald: success, green: success, teal: success,
        amber: warning, yellow: warning, orange: amber,
        red: danger, rose: danger,
        blue: info, sky: info, indigo: info, cyan: info,
        violet: purple, purple,
      },
      // Inter for everything in the UI; Cormorant Garamond (font-display) only for the sidebar wordmark and PDF titles.
      // The Google Fonts are loaded in src/index.css.
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Cormorant Garamond', 'Georgia', 'serif'],
        serif: ['Cormorant Garamond', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(41,43,39,.04)',
        pop: '0 10px 30px rgba(41,43,39,.12), 0 2px 6px rgba(41,43,39,.06)',
      },
      // Custom size `tap` = 44 px, the minimum touch target on phones (SRS usability rule). Used as
      // min-h-tap / min-w-tap and by the .tap class in src/index.css.
      minHeight: { tap: '44px' },
      minWidth: { tap: '44px' },
    },
  },
  // No Tailwind plugins used.
  plugins: [],
};
