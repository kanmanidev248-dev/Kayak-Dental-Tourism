import type { Metadata } from 'next';
import AdminLoginPage from '@/components/pages/admin/AdminLoginPage';

export const metadata: Metadata = { title: 'Admin Login' };

export default function Page() {
  return <AdminLoginPage />;
}
