/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#04070d',
          900: '#060b14',
          850: '#0a1220',
          800: '#0d1728',
          700: '#12203a',
        },
        cyan: {
          glow: '#22d3ee',
        },
      },
      fontFamily: {
        orbitron: ['Orbitron', 'sans-serif'],
        rajdhani: ['Rajdhani', 'sans-serif'],
      },
      boxShadow: {
        'cyan-glow': '0 0 24px rgba(34, 211, 238, 0.35), inset 0 0 12px rgba(34, 211, 238, 0.08)',
        'cyan-glow-sm': '0 0 12px rgba(34, 211, 238, 0.3)',
        'orb-glow': '0 0 60px rgba(34, 211, 238, 0.5), 0 0 120px rgba(34, 211, 238, 0.2)',
      },
      keyframes: {
        'orb-spin': {
          '0%': { transform: 'rotate(0deg) scale(1)' },
          '50%': { transform: 'rotate(180deg) scale(1.05)' },
          '100%': { transform: 'rotate(360deg) scale(1)' },
        },
        'orb-pulse': {
          '0%, 100%': { opacity: '0.7', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.08)' },
        },
        'scan-line': {
          '0%': { top: '0%' },
          '100%': { top: '100%' },
        },
        'border-flow': {
          '0%, 100%': { borderColor: 'rgba(34, 211, 238, 0.4)' },
          '50%': { borderColor: 'rgba(34, 211, 238, 0.9)' },
        },
      },
      animation: {
        'orb-spin': 'orb-spin 8s linear infinite',
        'orb-pulse': 'orb-pulse 3s ease-in-out infinite',
        'scan-line': 'scan-line 2.5s linear infinite',
        'border-flow': 'border-flow 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
