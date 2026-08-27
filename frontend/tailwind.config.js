/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        loop: {
          950: '#0F0E1E',
          900: '#15132B',
          700: '#2C2650',
          500: '#6C5CE7',
          400: '#8B7CF6',
        },
      },
    },
  },
  plugins: [],
};
