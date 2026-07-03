/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      colors: {
        // Semantic surface tokens (driven by CSS vars for light/dark theming).
        canvas: "var(--canvas)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        "surface-3": "var(--surface-3)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        ink: "var(--ink)",
        "ink-2": "var(--ink-2)",
        "ink-3": "var(--ink-3)",
        brand: {
          DEFAULT: "#6d5cf0",
          50: "#f2f0ff",
          100: "#e7e3ff",
          200: "#d1c9ff",
          300: "#b3a4ff",
          400: "#9179fb",
          500: "#6d5cf0",
          600: "#5a41e0",
          700: "#4c33c4",
          800: "#3f2c9e",
          900: "#362a7d",
        },
      },
      boxShadow: {
        card: "0 1px 2px 0 rgba(16, 15, 40, 0.06), 0 1px 3px 0 rgba(16, 15, 40, 0.08)",
        "card-drag":
          "0 12px 32px -8px rgba(50, 40, 120, 0.35), 0 4px 12px -2px rgba(50, 40, 120, 0.22)",
        pop: "0 8px 30px -6px rgba(20, 18, 55, 0.22), 0 2px 8px -2px rgba(20, 18, 55, 0.14)",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.18s ease-out",
        "scale-in": "scale-in 0.14s ease-out",
        "slide-up": "slide-up 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
};
