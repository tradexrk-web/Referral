import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        gold: {
          50: "#fdf9ef",
          100: "#f9eed2",
          200: "#f2dba4",
          300: "#e9c26d",
          400: "#e1ad46",
          500: "#dc9f38",
          600: "#c28121",
          700: "#a96f0a",
          800: "#85520f",
          900: "#6d4312",
        },
        navy: {
          50: "#fdf9ef",
          100: "#f4efe4",
          200: "#e6decb",
          600: "#a96f0a",
          700: "#27272a",
          800: "#18181b",
          900: "#111111",
        },
      },
      fontFamily: {
        serif: ["Lora", "Georgia", "Cambria", "Times New Roman", "serif"],
        sans: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
