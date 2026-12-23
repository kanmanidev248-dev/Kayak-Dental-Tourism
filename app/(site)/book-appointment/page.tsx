import type { Metadata } from 'next';
import AppointmentPage from '@/components/pages/AppointmentPage';

export const metadata: Metadata = { title: 'Book an Appointment' };

export default function Page() {
  return <AppointmentPage />;
}
