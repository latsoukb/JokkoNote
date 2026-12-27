/** @type {import('tailwindcss').Config} */
const color = (name) => `hsl(var(--${name}) / <alpha-value>)`;
module.exports = {
  darkMode: ['class'],
  content: ['./src/**/*.{js,jsx}', './public/index.html'],
  theme: {
    extend: {
      colors: {
        canvas: color('canvas'),
        surface: color('surface'),
        label: { DEFAULT: color('label'), 2: color('label-2') },
        fill: color('fill'),
        line: color('line'),
        accent: { DEFAULT: color('accent'), text: color('accent-text') },
        jokko: '#FF7700',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
