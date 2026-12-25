import type { Metadata } from 'next';
import AdminAppointments from '@/components/pages/admin/AdminAppointments';

export const metadata: Metadata = { title: 'Admin · Appointments' };

export default function Page() {
  return <AdminAppointments />;
}
