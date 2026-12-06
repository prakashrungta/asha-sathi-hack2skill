/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F8FAFC',
        navy: {
          900: '#0F172A',
        },
        teal: {
          600: '#0D9488',
        },
        cobalt: {
          600: '#2563EB',
        },
        emerald: {
          600: '#059669',
        },
        amber: {
          600: '#D97706',
        },
        crimson: {
          600: '#DC2626',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      }
    },
  },
  plugins: [],
};
