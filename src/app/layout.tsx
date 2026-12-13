import '@fontsource-variable/dm-sans'
import '@fontsource-variable/noto-sans-tamil'
import '@fontsource-variable/fraunces'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { PrefsProvider } from '@/lib/i18n/provider'
import { SessionProvider } from '@/lib/auth/session'
import { ServiceWorker } from '@/components/service-worker'


export const metadata: Metadata = {
  title: {
    default: 'Palli — School Management for Tamil Nadu',
    template: '%s · Palli',
  },
  description:
    'Mobile-first school management for Tamil Nadu private schools. Class registers, family leave requests, fee tracking and report cards — in English and Tamil.',
  applicationName: 'Palli',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Palli',
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192' }],
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fdfcf8' },
    { media: '(prefers-color-scheme: dark)', color: '#0d1c2c' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Apply stored theme before paint so there is no light flash on a dark device. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{document.documentElement.dataset.motion=localStorage.getItem('palli.motion')||'on';var t=localStorage.getItem('palli.theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="antialiased">
        <PrefsProvider>
          <SessionProvider>{children}</SessionProvider>
        </PrefsProvider>
        <ServiceWorker />
      </body>
    </html>
  )
}
