import type { Config } from "tailwindcss";

/** Night-blue glass palette, matching the login page: deep blue over the train photo, frosted white glass, bright blue actions.
 *  The old class names (text-ink, text-muted, border-line, bg-paper, text-rail ...) keep working and now map to this theme. */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: "#06122F",
        ink: "#f2f7ff",
        muted: "#b4c6e0",
        line: "rgba(255,255,255,0.22)",
        paper: "rgba(255,255,255,0.08)",
        rail: { DEFAULT: "#8cc4ff", dark: "#5aa8ff", soft: "rgba(140,196,255,0.18)" },
        go: { DEFAULT: "#52e3a9", soft: "rgba(61,220,151,0.16)" },
        caution: { DEFAULT: "#ffc766", soft: "rgba(255,184,77,0.18)" },
        stop: { DEFAULT: "#ff9d90", soft: "rgba(255,107,94,0.2)" },
      },
      // every box, banner and panel in the app uses these corners, so nothing is sharp
      borderRadius: { DEFAULT: "0.75rem", md: "1rem", lg: "1.25rem" },
      fontFamily: {
        sans: ["var(--font-barlow)", "system-ui", "sans-serif"],
        display: ["var(--font-barlow-condensed)", "var(--font-barlow)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
