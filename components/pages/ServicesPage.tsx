'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Filter } from 'lucide-react';
import { servicesAPI } from '@/lib/api';
import type { Service } from '@/lib/types';

const SERVICE_IMAGES: Record<string, string> = {
  'dental-implants': '/assets/about-clinic-real.webp',
  'full-mouth-rehabilitation': '/assets/treatment-2-rehab.webp',
  'cosmetic-dentistry': '/assets/treatment-3-cosmetic.webp',
  'crowns-and-bridges': '/assets/treatment-4-crowns.webp',
  'root-canal-treatment': '/assets/treatment-5-root-canal.webp',
  'teeth-alignment': '/assets/card-orthodontics-hd.webp',
  'braces': '/assets/treatment-orthodontics.webp',
  'clear-aligners': '/assets/card-braces.webp',
  'oral-surgery': '/assets/treatment-7-oral-surgery.webp',
  'pediatric-dentistry': '/assets/treatment-8-pediatric-child.webp',
};

const DEMO_SERVICES: Service[] = [
  { _id: '1', name: 'Dental Implants', slug: 'dental-implants', shortDescription: 'Permanent titanium tooth replacements that look, feel, and function 100% naturally.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '2', name: 'Full Mouth Rehabilitation', slug: 'full-mouth-rehabilitation', shortDescription: 'Complete smile restoration combining implants, crowns, and digital 3D smile design.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '3', name: 'Cosmetic Dentistry', slug: 'cosmetic-dentistry', shortDescription: 'Transform your smile with porcelain veneers, smile makeovers, and whitening.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '4', name: 'Crowns & Bridges', slug: 'crowns-and-bridges', shortDescription: 'Premium Zirconia and PFM restorations engineered for maximum strength.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '5', name: 'Root Canal Treatment', slug: 'root-canal-treatment', shortDescription: 'Painless single-visit endodontic therapy designed to save your natural teeth.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '6', name: 'Teeth Alignment', slug: 'teeth-alignment', shortDescription: 'Correct misaligned teeth with braces or modern orthodontic solutions for a healthier, confident smile.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '7', name: 'Braces', slug: 'braces', shortDescription: 'Traditional and ceramic braces for effective, reliable teeth straightening at any age.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '8', name: 'Clear Aligners', slug: 'clear-aligners', shortDescription: 'Nearly invisible aligners for discreet, comfortable orthodontic treatment.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '9', name: 'Oral & Maxillofacial Surgery', slug: 'oral-surgery', shortDescription: 'Expert surgical solutions for complex wisdom teeth, jaw, and facial conditions.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
  { _id: '10', name: 'Pediatric Dentistry', slug: 'pediatric-dentistry', shortDescription: 'Gentle, painless, and fun dental care tailored specifically for children.', description: '', benefits: [], treatmentProcess: '', whoNeeds: '', duration: '', image: '', status: 'active', createdAt: '' },
];

const ServicesPage: React.FC = () => {
  const router = useRouter();
  // null = still loading. The admin-managed list from the API always wins;
  // the built-in list is only used when the server can't be reached.
  const [services, setServices] = useState<Service[] | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    servicesAPI.getAll()
      .then(r => setServices(Array.isArray(r.data?.data) ? r.data.data : []))
      .catch(() => setServices(DEMO_SERVICES));
  }, []);

  const list = (services ?? []).filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ paddingTop: '70px' }}>
      {/* Header */}
      <section className="treatment-hero">
        <div className="container" style={{ position: 'relative', zIndex: 2, textAlign: 'left' }}>
          <div className="badge badge-white" style={{ marginBottom: '1rem', display: 'inline-flex', boxShadow: '0 2px 8px rgba(0,0,0,0.3)' }}>Our Treatments</div>
          <h1 className="treatment-hero__title font-display text-white" style={{ textAlign: 'left', margin: '0 0 0.75rem 0', fontSize: 'clamp(2.2rem, 4vw, 3.2rem)', fontWeight: 700, textShadow: '0 2px 14px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.9)' }}>Comprehensive Dental Services</h1>
          <p className="treatment-hero__desc" style={{ color: 'rgba(255,255,255,0.95)', marginTop: '0', maxWidth: '620px', textAlign: 'left', fontSize: '1.1rem', lineHeight: 1.6, textShadow: '0 1px 8px rgba(0,0,0,0.7)' }}>
            From routine check-ups to advanced cosmetic transformations — we provide world-class dental care with gentle hands.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {/* Search */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', maxWidth: 400, margin: '0 auto 2.5rem', background: 'var(--gray-50)', border: '1.5px solid var(--gray-200)', borderRadius: '50px', padding: '0.5rem 1rem' }}>
            <Filter size={16} style={{ color: 'var(--gray-400)', flexShrink: 0 }} />
            <input
              type="text"
              placeholder="Search services..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ border: 'none', background: 'none', flex: 1, fontSize: '0.9rem', outline: 'none' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(280px, 100%), 1fr))', gap: '1.75rem' }}>
            {list.map(service => {
              // An image uploaded in admin takes priority over the built-in artwork.
              const imgSrc = service.image || SERVICE_IMAGES[service.slug] || '/assets/about-clinic-real.webp';

              return (
                <div
                  key={service._id}
                  role="link"
                  tabIndex={0}
                  aria-label={`${service.name} — view treatment details`}
                  onClick={() => router.push(`/services/${service.slug}`)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/services/${service.slug}`); } }}
                  style={{
                    background: 'white',
                    border: '1.5px solid var(--gray-100)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    transition: 'var(--transition)',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                  className="card"
                >
                  <div style={{ height: 180, width: '100%', overflow: 'hidden', background: '#f3f4f6', position: 'relative' }}>
                    <img
                      src={imgSrc}
                      alt={service.name}
                      loading="lazy"
                      decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                  <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--gray-800)', marginBottom: '0.5rem' }}>{service.name}</h2>
                    <p style={{ fontSize: '0.875rem', color: 'var(--gray-500)', lineHeight: 1.6, marginBottom: '1.25rem', flexGrow: 1 }}>{service.shortDescription}</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 600, color: 'var(--cyan-600)', marginTop: 'auto' }}>
                      Learn More <ArrowRight size={14} color="currentColor" style={{ color: 'currentColor', stroke: 'currentColor', flexShrink: 0 }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {services === null && (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--gray-500)' }} aria-busy="true">
              Loading treatments…
            </div>
          )}
          {services !== null && list.length === 0 && (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--gray-500)' }}>
              {search ? `No services found matching "${search}"` : 'Treatments will be listed here soon.'}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default ServicesPage;
