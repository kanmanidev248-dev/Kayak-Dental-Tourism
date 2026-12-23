import type { Metadata } from 'next';
import AdminGate from '@/components/AdminGate/AdminGate';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
