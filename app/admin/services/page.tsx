import type { Metadata } from 'next';
import AdminServices from '@/components/pages/admin/AdminServices';

export const metadata: Metadata = { title: 'Admin · Services' };

export default function Page() {
  return <AdminServices />;
}
