import type { Metadata } from 'next';
import AdminTestimonials from '@/components/pages/admin/AdminTestimonials';

export const metadata: Metadata = { title: 'Admin · Testimonials' };

export default function Page() {
  return <AdminTestimonials />;
}
