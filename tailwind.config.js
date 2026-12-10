/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        candy: { pink: "#FF6FB5", purple: "#8B5CF6", deep: "#3B1D6E", gold: "#FFC83D", mint: "#4ADE80", sky: "#38BDF8", cream: "#FFF4E6", red: "#FF4D6D", orange: "#FF9F1C", night: "#1E0F3D", lilac: "#E9D5FF" },
      },
      fontFamily: {
        display: ["Fredoka_700Bold"],
        "candy-black": ["Fredoka_700Bold"],
        "candy-bold": ["Fredoka_600SemiBold"],
        "candy-medium": ["Fredoka_500Medium"],
        "candy": ["Fredoka_400Regular"],
      },
    },
  },
  plugins: [],
};
