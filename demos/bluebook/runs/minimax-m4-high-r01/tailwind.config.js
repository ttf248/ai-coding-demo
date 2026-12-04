/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { brand: "#fe2c55" },
      boxShadow: { card: "0 1px 2px rgba(0,0,0,0.06)", "card-hover": "0 8px 20px rgba(0,0,0,0.12)" },
    },
  },
  plugins: [],
};
