import type { Metadata } from 'next';
import AppointmentPage from '@/components/pages/AppointmentPage';

export const metadata: Metadata = { title: 'Free Online Consultation' };

export default function Page() {
  return <AppointmentPage />;
}
