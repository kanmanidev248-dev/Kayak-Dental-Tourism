import type { Metadata } from 'next';
import DentalTourismPage from '@/components/pages/DentalTourismPage';

export const metadata: Metadata = { title: 'Dental Tourism in India' };

export default function Page() {
  return <DentalTourismPage />;
}
