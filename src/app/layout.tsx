import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Prewise | Request Workflow Desk',
  description:
    'Request approval workflow demo with server-validated transitions, structured AI intake, and an audit trail.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
