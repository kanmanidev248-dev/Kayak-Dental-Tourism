'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { videoPoster } from '@/lib/siteVideos';
import { Star, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Smile, HeartHandshake } from 'lucide-react';
import { usePatientVideos } from '@/lib/usePatientVideos';
import ReviewQuote from '@/components/ReviewQuote/ReviewQuote';
import '@/styles/DentalTourismPage.css';

const TestimonialsPage: React.FC = () => {
  const router = useRouter();
  // The video reviews switched on in Admin → Patient Feedback (null while loading).
  const patientVideos = usePatientVideos();
  const videoList = patientVideos ?? [];
  const avg = videoList.length
    ? (videoList.reduce((a, v) => a + v.stars, 0) / videoList.length).toFixed(1)
    : '5.0';

  // Carousel state for Patient Reviews & Stories
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [readingCount, setReadingCount] = useState(0); // reviews opened with "Read more"
  const onQuoteToggle = (open: boolean) => setReadingCount((n) => Math.max(0, n + (open ? 1 : -1)));
  const [cardsPerView, setCardsPerView] = useState(3);

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      setCardsPerView(w < 640 ? 1 : w < 1024 ? 2 : 3);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Never show the same video twice side by side when there are only a few.
  const visibleSlots = Math.min(cardsPerView, videoList.length);
  const startIdx = videoList.length ? activeVideoIdx % videoList.length : 0;

  // Directional manual scroll indicator states
  const [showLeftIcon, setShowLeftIcon] = useState(false);
  const [showRightIcon, setShowRightIcon] = useState(false);
  const leftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);

  const [isSection2Dragging, setIsSection2Dragging] = useState(false);
  const section2DragStartXRef = useRef<number | null>(null);

  const triggerLeftIcon = () => {
    setShowLeftIcon(true);
    setShowRightIcon(false);
    if (leftTimerRef.current) clearTimeout(leftTimerRef.current);
    if (rightTimerRef.current) clearTimeout(rightTimerRef.current);
    leftTimerRef.current = setTimeout(() => setShowLeftIcon(false), 1800);
  };

  const triggerRightIcon = () => {
    setShowRightIcon(true);
    setShowLeftIcon(false);
    if (rightTimerRef.current) clearTimeout(rightTimerRef.current);
    if (leftTimerRef.current) clearTimeout(leftTimerRef.current);
    rightTimerRef.current = setTimeout(() => setShowRightIcon(false), 1800);
  };

  const handlePrevSlide = () => {
    if (!videoList.length) return;
    setActiveVideoIdx((prev) => (prev % videoList.length - 1 + videoList.length) % videoList.length);
    triggerLeftIcon();
  };

  const handleNextSlide = () => {
    if (!videoList.length) return;
    setActiveVideoIdx((prev) => (prev % videoList.length + 1) % videoList.length);
    triggerRightIcon();
  };

  const wheelThrottleRef = useRef<number>(0);
  const handleWheel = (e: React.WheelEvent) => {
    const isHorizontal = Math.abs(e.deltaX) >= Math.abs(e.deltaY);
    const delta = isHorizontal ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 12) return;

    const now = Date.now();
    if (delta > 0) {
      triggerRightIcon();
      if (now - wheelThrottleRef.current > 450) {
        wheelThrottleRef.current = now;
        handleNextSlide();
      }
    } else {
      triggerLeftIcon();
      if (now - wheelThrottleRef.current > 450) {
        wheelThrottleRef.current = now;
        handlePrevSlide();
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEndX(null);
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const currentX = e.targetTouches[0].clientX;
    setTouchEndX(currentX);
    if (touchStartX !== null) {
      const diff = touchStartX - currentX;
      if (diff > 15) {
        triggerRightIcon();
      } else if (diff < -15) {
        triggerLeftIcon();
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchStartX !== null && touchEndX !== null) {
      const distance = touchStartX - touchEndX;
      if (distance > 40) {
        handleNextSlide();
      } else if (distance < -40) {
        handlePrevSlide();
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    section2DragStartXRef.current = e.clientX;
    setIsSection2Dragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isSection2Dragging || section2DragStartXRef.current === null) return;
    const diff = section2DragStartXRef.current - e.clientX;
    if (diff > 15) {
      triggerRightIcon();
    } else if (diff < -15) {
      triggerLeftIcon();
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (isSection2Dragging && section2DragStartXRef.current !== null) {
      const distance = section2DragStartXRef.current - e.clientX;
      if (distance > 45) {
        handleNextSlide();
      } else if (distance < -45) {
        handlePrevSlide();
      }
    }
    setIsSection2Dragging(false);
    section2DragStartXRef.current = null;
  };

  // Auto-scroll (pauses on hover or while a video plays); only when there are more videos than fit.
  useEffect(() => {
    if (isHovered || isPlayingVideo || readingCount > 0 || videoList.length <= cardsPerView) return;
    const timer = setInterval(() => {
      setActiveVideoIdx((prev) => (prev % videoList.length + 1) % videoList.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isHovered, isPlayingVideo, readingCount, videoList.length, cardsPerView]);

  return (
    <div style={{ paddingTop: '70px' }}>
      {/* ── Hero Banner Section ── */}
      <section className="testimonials-hero">
        <div className="container" style={{ position: 'relative', zIndex: 2, textAlign: 'left' }}>
          <div className="badge badge-white" style={{ marginBottom: '0.85rem', display: 'inline-flex' }}>Patient Stories</div>
          <h1 className="section-title text-white" style={{ textAlign: 'left', margin: '0 0 0.6rem 0', fontSize: 'clamp(2rem, 3.8vw, 3rem)' }}>What Our Patients Say</h1>
          <p style={{ color: 'rgba(255,255,255,0.9)', marginTop: '0', maxWidth: '600px', textAlign: 'left', fontSize: '1.05rem', lineHeight: 1.6 }}>
            Real experiences and authentic reviews from patients who trusted us with their smile transformations across the globe.
          </p>
        </div>
      </section>

      {/* ── Patient Reviews: the videos switched on in Admin → Patient Feedback ── */}
      <section id="reviews" className="section" style={{ background: '#ffffff' }}>
        <div className="container">
          <div className="text-center" style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div className="badge badge-cyan" style={{ marginBottom: '0.75rem', display: 'inline-flex' }}>Verified Reviews</div>
            <h2 className="section-title">Patient Reviews &amp; Stories</h2>
            <p style={{ color: 'var(--gray-600)', maxWidth: '600px', margin: '0.5rem auto 0' }}>
              Watch real patient video testimonials from Denmark, Singapore, and across the globe.
            </p>
          </div>

          {patientVideos !== null && videoList.length === 0 && (
            <p className="testimonials-page__empty" style={{ textAlign: 'center', color: 'var(--gray-600)', margin: '0 auto', maxWidth: '520px' }}>
              Patient video stories will appear here soon.
            </p>
          )}

          {videoList.length > 0 && (
          <div
            className="testimonials-page__slider-wrap"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            <div
              className="testimonials-page__slider-container"
              onWheel={handleWheel}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={() => {
                if (isSection2Dragging) {
                  setIsSection2Dragging(false);
                  section2DragStartXRef.current = null;
                }
              }}
            >
              {/* Left Arrow Button – visible strictly on manual swipe/scroll */}
              <button
                type="button"
                className={`testimonials-page__arrow-btn testimonials-page__arrow-btn--prev ${showLeftIcon ? 'is-visible' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrevSlide();
                  e.currentTarget.blur();
                }}
                aria-label="Previous Testimonial Video"
              >
                <ChevronLeft size={25} strokeWidth={2.8} />
              </button>

              {/* Right Arrow Button – visible strictly on manual swipe/scroll */}
              <button
                type="button"
                className={`testimonials-page__arrow-btn testimonials-page__arrow-btn--next ${showRightIcon ? 'is-visible' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleNextSlide();
                  e.currentTarget.blur();
                }}
                aria-label="Next Testimonial Video"
              >
                <ChevronRight size={25} strokeWidth={2.8} />
              </button>

              {/* Cards Grid: Mobile = 1 card, Tablet = 2 cards, Desktop = 3 cards */}
              <div className="testimonials-page__cards-grid">
                {Array.from({ length: visibleSlots }, (_, offset) => offset).map((offset) => {
                  const itemIndex = (startIdx + offset) % videoList.length;
                  const v = videoList[itemIndex];
                  if (!v) return null;
                  return (
                    <motion.div
                      key={`${v.id}-${offset}`}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                      className="testimonials-page__card"
                    >
                      {/* Video Area */}
                      <div className="testimonials-page__video-wrap">
                        <video
                          src={v.videoSrc}
                          poster={videoPoster(v.videoSrc)}
                          controls
                          preload="metadata"
                          playsInline
                          onPlay={() => setIsPlayingVideo(true)}
                          onPause={() => setIsPlayingVideo(false)}
                          onEnded={() => setIsPlayingVideo(false)}
                        />
                      </div>

                      {/* Card Info */}
                      <div className="testimonials-page__card-body">
                        <div className="testimonials-page__card-top">
                          <div className="testimonials-page__card-stars">
                            {Array.from({ length: v.stars || 5 }).map((_, j) => (
                              <Star key={j} size={13} fill="#fbbf24" color="#fbbf24" />
                            ))}
                          </div>
                          {v.subject && (
                            <span className="testimonials-page__card-tag">
                              {v.subject}
                            </span>
                          )}
                        </div>

                        <ReviewQuote message={v.message} onToggle={onQuoteToggle} />

                        <div className="testimonials-page__card-person">
                          <div className="testimonials-page__card-name">{v.name}</div>
                          <div className="testimonials-page__card-location">
                            <CheckCircle2 size={12} color="#25D366" /> Verified Patient
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Slider Dots */}
            {videoList.length > visibleSlots && (
              <div className="testimonials-page__dots">
                {videoList.map((_, i) => (
                  <button
                    key={i}
                    className={`testimonials-page__dot ${i === startIdx ? 'testimonials-page__dot--active' : ''}`}
                    onClick={(e) => {
                      setActiveVideoIdx(i);
                      e.currentTarget.blur();
                    }}
                    aria-label={`Go to slide ${i + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
          )}
        </div>
      </section>

      {/* ── Patient Feedback stats: three small cards on a light background (the CTA below is purple) ── */}
      <section id="feedback" className="section testimonials-stats-section">
        <div className="container" style={{ maxWidth: '1000px', margin: '0 auto', textAlign: 'center' }}>
          <div style={{ marginBottom: '2.25rem' }}>
            <div className="badge badge-purple" style={{ marginBottom: '0.75rem', display: 'inline-flex' }}>Patient Feedback</div>
            <h2 className="section-title" style={{ margin: '0 auto 0.5rem auto', textAlign: 'center' }}>
              Trusted Quality &amp; <span style={{ whiteSpace: 'nowrap' }}>Patient Satisfaction</span>
            </h2>
            <p style={{ color: 'var(--gray-600)', maxWidth: '620px', margin: '0.5rem auto 0', fontSize: '0.95rem' }}>
              Our commitment to painless treatments and world-class dental care reflects in every smile we create.
            </p>
          </div>

          <div className="testimonials-stats-row">
            <div className="testimonials-stat-card">
              <span className="testimonials-stat-icon" aria-hidden="true"><Star /></span>
              <div className="testimonials-stat-num">{avg}</div>
              <div className="testimonials-stat-stars" aria-label={`${avg} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map(i => <Star key={i} fill="#fbbf24" color="#fbbf24" aria-hidden="true" />)}
              </div>
              <div className="testimonials-stat-label">Average Patient Rating</div>
            </div>

            <div className="testimonials-stat-card">
              <span className="testimonials-stat-icon" aria-hidden="true"><Smile /></span>
              <div className="testimonials-stat-num">5,000+</div>
              <div className="testimonials-stat-label">Happy Smiles Transformed</div>
            </div>

            <div className="testimonials-stat-card">
              <span className="testimonials-stat-icon" aria-hidden="true"><HeartHandshake /></span>
              <div className="testimonials-stat-num">100%</div>
              <div className="testimonials-stat-label">Pain-free &amp; Gentle Care</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA Section ── */}
      <section className="about-cta">
        <div className="container">
          <div className="cta-content text-center">
            <h2 className="text-white mb-4">Ready to Experience World-Class Dental Care?</h2>
            <p className="text-white mb-8 max-w-2xl mx-auto opacity-90">
              Schedule your consultation today and take the first step towards a healthier, more beautiful smile.
            </p>
            <button
              className="btn btn-cyan btn-lg"
              onClick={() => router.push('/online-consultation')}
              style={{
                background: '#24E0E1',
                color: '#350d58',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                fontWeight: 700,
                borderRadius: '9999px',
                padding: '0.85rem 2.25rem',
                border: '1.5px solid #24E0E1',
                cursor: 'pointer'
              }}
            >
              <span>Book Online Consultation</span>
              <ArrowRight
                size={18}
                color="#350d58"
                style={{
                  color: '#350d58',
                  stroke: '#350d58',
                  fill: 'none',
                  flexShrink: 0
                }}
              />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default TestimonialsPage;
