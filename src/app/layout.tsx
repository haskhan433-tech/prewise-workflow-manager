import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Prewise Request Workflow Manager',
  description:
    'Role-based approval workflow platform enforcing Draft, Submitted, Approved, Rejected, and Cancelled transitions.',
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
