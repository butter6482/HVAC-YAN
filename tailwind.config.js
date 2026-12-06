/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        gray: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(shade =>
          [shade, `rgb(var(--gray-${shade}) / <alpha-value>)`],
        )),
        surface: 'rgb(var(--surface) / <alpha-value>)',
        secondary: '#0891B2',
        accent: '#06B6D4',
        light: '#EEF4FA',
        dark: '#081321',
        glass: {
          border: 'rgb(var(--glass-edge) / <alpha-value>)',
          tint: 'rgb(var(--glass-tint) / <alpha-value>)',
        },
        // Brand
        primary: {
          50:  'rgb(var(--primary-soft) / <alpha-value>)',
          100: 'rgb(var(--primary-muted) / <alpha-value>)',
          200: 'rgb(var(--primary-border) / <alpha-value>)',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e3a5f',
          900: '#1e2d4a',
        },
        // Status colors
        status: {
          pending:   '#EAB308', // yellow
          scheduled: '#2563EB', // blue
          completed: '#22C55E', // green
          cancelled: '#ef4444', // red
          overdue:   '#dc2626', // dark red
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glass: 'var(--glass-shadow)',
      },
      backdropBlur: {
        glass: '24px',
      },
    },
  },
  plugins: [],
}
