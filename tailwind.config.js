/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#eef6ff", 100: "#cce3fd", 500: "#257de0", 600: "#2370cd", 700: "#1757ac", 900: "#0e3d7e" },
      },
    },
  },
  plugins: [],
};
