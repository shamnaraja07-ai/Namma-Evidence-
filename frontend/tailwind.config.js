/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0A0A0A',
        card: '#141414',
        borderSubtle: '#2A2A2A',
        ink: '#F5F5F5',
        muted: '#A3A3A3',
        amberAccent: '#FFB020',
        danger: '#FF5252',
        verified: '#4CAF50'
      },
      fontFamily: {
        heading: ['"Space Grotesk"', '"Noto Sans Tamil"', 'sans-serif'],
        sans: ['"Inter"', '"Noto Sans Tamil"', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Inter"', 'sans-serif']
      },
      boxShadow: {
        amberGlow: '0 0 24px rgba(255, 176, 32, 0.22)'
      }
    }
  },
  plugins: []
};
