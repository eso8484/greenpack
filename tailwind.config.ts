import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#22c55e",
          dark: "#16a34a",
          light: "#86efac",
        },
        green: {
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          300: "#86efac",
          400: "#4ade80",
          500: "#22c55e",
          600: "#16a34a",
          700: "#15803d",
          800: "#166534",
          900: "#14532d",
          950: "#052e16",
        },
        // ── Simple Luxury Packages palette (build prompt §4) ──────────────────
        // Deep green for headers and buttons, gold for thin lines and small
        // accents, ivory for the page. Contrast was checked, not assumed:
        //   forest-800 on ivory ≈ 11:1 · ivory on forest-800 ≈ 11:1
        //   gold-500 on forest-800 ≈ 5.1:1 (fine as text on green)
        //   gold-500 on ivory ≈ 2.2:1 — DECORATION ONLY on light grounds;
        //   use gold-700 (≈ 4.7:1) when gold text must sit on ivory.
        forest: {
          DEFAULT: "#0F3D2E",
          50: "#EFF6F2",
          100: "#D8EAE0",
          200: "#B2D4C3",
          300: "#83B79F",
          400: "#559679",
          500: "#33785B",
          600: "#226146",
          700: "#174E38",
          800: "#0F3D2E",
          900: "#0B2F23",
          950: "#061C15",
        },
        gold: {
          DEFAULT: "#C9A24B",
          50: "#FBF7EC",
          100: "#F4EAD0",
          200: "#E9D5A3",
          300: "#DDBE74",
          400: "#D3AE5C",
          500: "#C9A24B",
          600: "#B08A35",
          700: "#8A6A1F",
          800: "#6B5218",
          900: "#4D3B12",
        },
        ivory: {
          DEFAULT: "#FAF6EC",
          50: "#FFFDF8",
          100: "#FAF6EC",
          200: "#F3ECDB",
          300: "#E8DEC6",
        },
        ink: {
          DEFAULT: "#16231D",
          soft: "#3D4A43",
          muted: "#56645C",
        },
        // Warm "deal" accent — used for prices, hot/deal badges and CTAs that
        // need to pop against the green brand (marketplace energy).
        accent: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
          700: "#c2410c",
          800: "#9a3412",
          900: "#7c2d12",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        // Headings only. Prices and figures stay in Inter: Playfair has no ₦
        // glyph, and a fallback glyph mid-price looks like a typo.
        display: ["var(--font-display)", "Georgia", "Cambria", "serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(15, 61, 46, 0.04), 0 12px 32px -18px rgba(15, 61, 46, 0.22)",
        lift: "0 2px 6px rgba(15, 61, 46, 0.06), 0 28px 56px -24px rgba(15, 61, 46, 0.32)",
      },
      animation: {
        "fade-in": "fadeIn 0.5s ease-in-out",
        "slide-up": "slideUp 0.5s ease-out",
        "scale-in": "scaleIn 0.3s ease-out",
        marquee: "marquee 32s linear infinite",
        float: "float 7s ease-in-out infinite",
        "float-slow": "float 11s ease-in-out infinite",
        shimmer: "shimmer 2.2s linear infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(20px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        scaleIn: {
          "0%": { transform: "scale(0.9)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-14px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
