import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#07111f",
          900: "#0c1729",
          800: "#13233d",
        },
        accent: {
          50: "#effaf9",
          100: "#d5f5f2",
          500: "#20b7a8",
          600: "#16988c",
          700: "#11786e",
        },
        sand: {
          50: "#fff8f0",
          100: "#ffe8cf",
          500: "#f59e0b",
        },
      },
      boxShadow: {
        glow: "0 20px 80px rgba(16, 185, 129, 0.16)",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
