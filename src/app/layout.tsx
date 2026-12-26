import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource/barlow-condensed/latin-700.css'
import './globals.css'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://nba-predictor-iota.vercel.app'

const description = 'NBA win probabilities before tipoff, a record of first picks and postgame comparisons from the archive.'
const shareIcon = '/icons/icon-512x512.png'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Hardwood — Calibrated NBA forecasting',
    template: '%s · Hardwood',
  },
  description,
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Hardwood' },
  // Chrome probes /favicon.ico before it reads these tags, so the .ico is
  // generated as well as the SVG — without it every cold load takes a 404.
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: '/favicon.ico',
  },
  openGraph: {
    type: 'website',
    siteName: 'Hardwood',
    title: 'Hardwood — Calibrated NBA forecasting',
    description,
    url: siteUrl,
    images: [{ url: shareIcon, width: 512, height: 512, alt: 'Hardwood' }],
  },
  twitter: {
    card: 'summary',
    title: 'Hardwood — Calibrated NBA forecasting',
    description,
    images: [shareIcon],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#0c0705',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className="dark"
    >
      <head>
        <style>{`:root { --font-sans: "DM Sans Variable", Arial, sans-serif; --font-mono-numeric: "SFMono-Regular", Consolas, "Liberation Mono", monospace; --font-display: "Barlow Condensed", var(--font-sans); }`}</style>
      </head>
      <body className="min-h-screen bg-[var(--background)] text-[var(--text-primary)] antialiased font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-[var(--card-bg)] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  )
}
