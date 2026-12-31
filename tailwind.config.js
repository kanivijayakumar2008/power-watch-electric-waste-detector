/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        pw: {
          bg: '#090e17',
          surface: '#111822',
          elevated: '#161f2c',
          border: '#1e293b',
          borderBright: '#2b3a4f',
        },
      },
    },
  },
  plugins: [],
};
