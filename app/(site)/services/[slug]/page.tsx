import type { Metadata } from 'next';
import ServiceDetailPage from '@/components/pages/ServiceDetailPage';

type Props = { params: Promise<{ slug: string }> };

const titleFromSlug = (slug: string) =>
  slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: titleFromSlug(decodeURIComponent(slug)) };
}

export default function Page() {
  return <ServiceDetailPage />;
}
