import type { Metadata } from 'next';
import TestimonialsPage from '@/components/pages/TestimonialsPage';

export const metadata: Metadata = { title: 'Patient Testimonials' };

export default function Page() {
  return <TestimonialsPage />;
}
