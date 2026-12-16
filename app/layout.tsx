import '@fontsource-variable/dm-sans/index.css'
import '@fontsource/anton/latin-400.css'
import './site.css'
export const metadata = {
  title: 'Pulp! — Jus de fruits en canette',
  description: 'Découvrez les jus de fruits Pulp!, quatre saveurs en canettes de 33 cl.',
  icons: { icon: '/art/icon.svg' },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  )
}
