import type { Metadata } from 'next';
import TravelVisaPage from '@/components/pages/TravelVisaPage';

export const metadata: Metadata = { title: 'Travel & Medical Visa' };

export default function Page() {
  return <TravelVisaPage />;
}
