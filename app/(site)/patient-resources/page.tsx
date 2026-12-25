import type { Metadata } from 'next';
import PatientResourcesPage from '@/components/pages/PatientResourcesPage';

export const metadata: Metadata = { title: 'Patient Resources' };

export default function Page() {
  return <PatientResourcesPage />;
}
