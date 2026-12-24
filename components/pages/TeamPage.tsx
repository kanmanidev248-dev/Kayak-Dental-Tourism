'use client';

import React, { useState } from 'react';
import { Award, User, Users, Star, ArrowRight } from 'lucide-react';
import AppointmentModal from '@/components/AppointmentModal/AppointmentModal';

// The clinic's doctors, shown on this page in this order.
const TEAM = [
  { name: 'Dr. V. Sahaana', qualification: 'BDS., FDS., FMC.', role: 'Founder & Chief Dental Surgeon', speciality: 'Root Canal – Fellowship', image: '/assets/dr-sahaana.webp', width: 640, height: 639 },
  { name: 'Dr. M.A. Fysal Yousuf', qualification: 'BDS., FDS.', role: 'Dental Surgeon', speciality: 'Root Canal – Fellowship', image: '', width: 0, height: 0 },
];

const photoStyle: React.CSSProperties = { width: '100%', aspectRatio: '1 / 1', display: 'block', flexShrink: 0, background: 'linear-gradient(135deg,var(--purple-50),var(--cyan-50))' };

const TeamPage: React.FC = () => {
  const [showModal, setShowModal] = useState(false);

  // Every booking button opens the same general booking form.
  const handleBookDoctor = () => setShowModal(true);

  return (
    <div style={{ paddingTop: '70px' }}>
      <section className="team-hero">
        <div className="container" style={{ position: 'relative', zIndex: 2, textAlign: 'left' }}>
          <div className="badge badge-white" style={{ marginBottom: '1rem', display: 'inline-flex' }}>Our Specialists</div>
          <h1 className="section-title text-white" style={{ textAlign: 'left', margin: '0 0 0.75rem 0', fontSize: 'clamp(2.2rem, 4vw, 3.2rem)' }}>Meet Our Expert Dental Team</h1>
          <p style={{ color: 'rgba(255,255,255,0.9)', marginTop: '0', maxWidth: '620px', textAlign: 'left', fontSize: '1.1rem', lineHeight: 1.6 }}>Experienced, caring professionals dedicated to your oral health and confidence</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '2rem', maxWidth: 820 }}>
            {TEAM.map(doc => (
              <div key={doc.name} style={{ background: 'white', border: '1.5px solid var(--gray-100)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-md)', transition: 'var(--transition)', display: 'flex', flexDirection: 'column', height: '100%' }} className="card">
                {doc.image ? (
                  <img src={doc.image} alt={`${doc.name}, ${doc.role}`} width={doc.width} height={doc.height} decoding="async" style={{ ...photoStyle, height: 'auto', objectFit: 'cover', objectPosition: 'center 20%' }} />
                ) : (
                  // No photo: same-size panel so both cards stay level
                  <div style={{ ...photoStyle, display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
                    <User size={72} style={{ color: 'var(--purple-300)' }} />
                  </div>
                )}
                <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                  <div style={{ flexGrow: 1, marginBottom: '1.25rem' }}>
                    <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--gray-800)', margin: 0 }}>{doc.name}</h2>
                    <p style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--gray-600)', margin: '0.2rem 0 0' }}>{doc.qualification}</p>
                    <p style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--purple-600)', margin: '0.5rem 0 0' }}>{doc.role}</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.825rem', color: 'var(--cyan-600)', fontWeight: 600, marginTop: '0.6rem' }}>
                      <Award size={15} style={{ flexShrink: 0 }} />{doc.speciality}
                    </div>
                  </div>
                  <button className="btn btn-primary btn-sm w-full" style={{ marginTop: 'auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#ffffff' }} onClick={handleBookDoctor}>
                    Book a Consultation <ArrowRight size={15} color="currentColor" style={{ color: 'currentColor', stroke: 'currentColor' }} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why our team */}
      <section className="section" style={{ background: 'var(--gray-50)' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <h2 className="section-title" style={{ marginBottom: '2.5rem' }}>
            Why Our <span style={{ color: 'var(--purple-600)' }}>Team Stands Out</span>
          </h2>
          <div className="team-why-grid">
            {[
              { icon: <Star size={24} />, title: 'Highly Qualified', desc: 'All doctors hold recognized degrees and specialized training.' },
              { icon: <Award size={24} />, title: 'Years of Experience', desc: 'Combined 40+ years of dental expertise across all specializations.' },
              { icon: <Users size={24} />, title: 'Patient-First Approach', desc: 'Every patient receives personalized attention and compassionate care.' },
              { icon: <Star size={24} fill="currentColor" style={{ color: '#fbbf24' }} />, title: '5-Star Rated', desc: 'Consistently rated 5 stars by thousands of satisfied patients.' },
            ].map((item, i) => (
              <div key={i} style={{ background: 'white', border: '1.5px solid var(--gray-100)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', textAlign: 'center' }}>
                <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'linear-gradient(135deg,var(--purple-100),var(--cyan-100))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)', margin: '0 auto 1rem' }}>{item.icon}</div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--gray-800)', marginBottom: '0.5rem' }}>{item.title}</h3>
                <p style={{ fontSize: '0.825rem', color: 'var(--gray-500)', lineHeight: 1.6 }}>{item.desc}</p>
              </div>
            ))}
          </div>
          <button className="btn btn-purple btn-lg" style={{ marginTop: '2.5rem', display: 'inline-flex', alignItems: 'center', gap: '8px' }} onClick={() => setShowModal(true)}>
            Book an Appointment <ArrowRight size={18} color="currentColor" style={{ color: 'currentColor', stroke: 'currentColor', flexShrink: 0 }} />
          </button>
        </div>
      </section>

      {showModal && <AppointmentModal onClose={() => setShowModal(false)} />}
    </div>
  );
};

export default TeamPage;
