import type { Metadata } from 'next';
import TeamPage from '@/components/pages/TeamPage';

export const metadata: Metadata = { title: 'Our Doctors' };

export default function Page() {
  return <TeamPage />;
}
