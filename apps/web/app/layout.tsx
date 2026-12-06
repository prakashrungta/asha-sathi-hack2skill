import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ASHA Saathi (आशा साथी) — Voice-Driven Health Workflow',
  description: 'One-handed Hindi/Hinglish voice PWA for rural ASHA health workers + ANM supervisory dashboard.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="hi">
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased">
        {children}
      </body>
    </html>
  );
}
