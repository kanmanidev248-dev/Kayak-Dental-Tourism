import type { Metadata } from 'next';
import AdminDoctors from '@/components/pages/admin/AdminDoctors';

export const metadata: Metadata = { title: 'Admin · Doctors' };

export default function Page() {
  return <AdminDoctors />;
}
