/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "rgb(var(--navy-950) / <alpha-value>)",
          900: "rgb(var(--navy-900) / <alpha-value>)",
          800: "rgb(var(--navy-800) / <alpha-value>)",
          700: "rgb(var(--navy-700) / <alpha-value>)",
        },
        cyanx: "rgb(var(--accent) / <alpha-value>)",
        violetx: "rgb(var(--accent-2) / <alpha-value>)",
        emeraldx: "rgb(var(--accent-3) / <alpha-value>)",
        muted: "#94A3B8",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Manrope", "Plus Jakarta Sans", "Inter", "sans-serif"],
        jakarta: ["Plus Jakarta Sans", "Inter", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgb(var(--accent) / .35), 0 0 32px -4px rgb(var(--accent) / .45)",
        glass: "0 10px 40px -12px rgba(0,0,0,.45)",
      },
      keyframes: {
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
        scan: { "0%": { top: "0%" }, "100%": { top: "100%" } },
        pulseglow: { "0%,100%": { opacity: ".55" }, "50%": { opacity: "1" } },
        wave: { "0%,100%": { transform: "scaleY(.35)" }, "50%": { transform: "scaleY(1)" } },
      },
      animation: {
        float: "float 6s ease-in-out infinite",
        scan: "scan 2.4s linear infinite",
        pulseglow: "pulseglow 2.6s ease-in-out infinite",
        wave: "wave 1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
