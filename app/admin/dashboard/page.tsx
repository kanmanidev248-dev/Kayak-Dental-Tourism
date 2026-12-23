import type { Metadata } from 'next';
import AdminDashboard from '@/components/pages/admin/AdminDashboard';

export const metadata: Metadata = { title: 'Admin · Dashboard' };

export default function Page() {
  return <AdminDashboard />;
}
