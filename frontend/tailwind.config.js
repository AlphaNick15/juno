/** @type {import('tailwindcss').Config} */
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
module.exports = {
  content: ["./src/**/*.{html,ts}"],
  // IMPORTANT: disable Preflight to prevent Tailwind's CSS reset
  // from fighting Angular Material's MDC component styles.
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        juno: {
          primary:   '#3b82f6',
          accent:    '#a855f7',
          success:   '#10b981',
          warning:   '#f59e0b',
          error:     '#ef4444',
          dark:      '#030712',
          surface:   '#111827',
          surface2:  '#1f2937',
          border:    '#374151',
          text:      '#f9fafb',
          muted:     '#9ca3af',
        }
      },
      fontFamily: {
        sans: ['Inter', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
