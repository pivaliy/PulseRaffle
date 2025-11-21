/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                anime: {
                    primary: '#FF0055', // Vibrant Pink
                    secondary: '#00CCFF', // Cyan
                    accent: '#FFD700', // Gold
                    dark: '#1A1A2E', // Dark Blue/Purple background
                    light: '#E94560', // Lighter accent
                }
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'], // Or a more anime-style font if imported
            },
            animation: {
                'spin-slow': 'spin 10s linear infinite',
                'bounce-slow': 'bounce 3s infinite',
                'gradient': 'gradient 3s ease infinite',
            },
            keyframes: {
                gradient: {
                    '0%, 100%': {
                        'background-size': '200% 200%',
                        'background-position': 'left center'
                    },
                    '50%': {
                        'background-size': '200% 200%',
                        'background-position': 'right center'
                    },
                },
            }
        },
    },
    plugins: [],
}
