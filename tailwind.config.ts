import type { Config } from "tailwindcss";

/** Dusk-railway glass palette. Old class names (text-ink, text-muted, border-line, bg-paper, text-rail ...) keep working and now map to the dark glass theme. */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: "#06121F",
        ink: "#EAF2FB",
        muted: "#9DB2C7",
        line: "rgba(255,255,255,0.14)",
        paper: "rgba(255,255,255,0.07)",
        rail: { DEFAULT: "#6DB3FF", dark: "#4A98EE", soft: "rgba(109,179,255,0.16)" },
        go: { DEFAULT: "#3DDC97", soft: "rgba(61,220,151,0.14)" },
        caution: { DEFAULT: "#FFB84D", soft: "rgba(255,184,77,0.14)" },
        stop: { DEFAULT: "#FF8A7C", soft: "rgba(255,107,94,0.16)" },
      },
      fontFamily: {
        sans: ["var(--font-barlow)", "system-ui", "sans-serif"],
        display: ["var(--font-barlow-condensed)", "var(--font-barlow)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
