import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: '#0E0E10',
          panel: '#16161A',
          elevated: '#1D1D23',
          line: '#26262C',
          ink: '#F4F4F5',
          muted: '#A1A1AA',
          amber: '#F59E0B',
          sintel: '#2DD4BF',
          shaman: '#FB7185',
        },
      },
      fontFamily: {
        sans: ['var(--font-space-grotesk)', 'var(--font-devanagari)', 'system-ui', 'sans-serif'],
        devanagari: ['var(--font-devanagari)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
