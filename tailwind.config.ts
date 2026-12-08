import type { Config } from "tailwindcss";

/** Daylight-railway palette that matches the login page: sky blue glass, navy text, blue actions.
 *  The old class names (text-ink, text-muted, border-line, bg-paper, text-rail ...) keep working and now map to this theme. */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: "#06121F",
        ink: "#0f2766",
        muted: "#5b6b8c",
        line: "rgba(20,86,224,0.16)",
        paper: "rgba(20,86,224,0.06)",
        rail: { DEFAULT: "#1456e0", dark: "#0a45c2", soft: "#e0ebff" },
        go: { DEFAULT: "#087a55", soft: "#dcf5ec" },
        caution: { DEFAULT: "#8a5200", soft: "#fdf0d5" },
        stop: { DEFAULT: "#b32d22", soft: "#fde8e5" },
      },
      fontFamily: {
        sans: ["var(--font-barlow)", "system-ui", "sans-serif"],
        display: ["var(--font-barlow-condensed)", "var(--font-barlow)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
