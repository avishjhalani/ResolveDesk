/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: '#080C14',
        panel: '#0F172A',
        panelLight: '#18233D',
        panelDark: '#0C1221',
        borderDefault: '#1E293B',
        borderMuted: '#334155',
        cyberCyan: '#00F5FF',
        cyberCyanDark: '#0891B2',
        emeraldStatus: '#10B981',
        amberStatus: '#F59E0B',
        redStatus: '#EF4444',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
