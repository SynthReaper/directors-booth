import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "Director's Booth — Acting-Direction Studio",
  description:
    'Straight dubbing gets the words across. Director’s Booth lets you direct the performance, line by line, and hear the difference.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Noto+Sans+Devanagari:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-studio-bg text-studio-ink antialiased selection:bg-studio-amber/30 selection:text-studio-ink">
        {children}
      </body>
    </html>
  );
}
