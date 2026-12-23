import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#000000",
        paper: "#ffffff",
        line: "#1c1c1c",
        hot: {
          red: "#ff3b30",
          blue: "#0a84ff",
          orange: "#ff9f0a",
          green: "#32d74b",
          yellow: "#ffd60a",
        },
      },
    },
  },
  plugins: [],
};
export default config;
