'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { SITE_VIDEOS, videoPoster } from '@/lib/siteVideos';
import { Star, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { testimonialsAPI, feedbackAPI } from '@/lib/api';
import type { Testimonial } from '@/lib/types';
import { getPublishedVideos, getVideoBlobUrl } from '@/lib/videoStorage';
import { isWrittenTestimonial, testimonialVideoUrl } from '@/lib/testimonialVideo';
import '@/styles/DentalTourismPage.css';

const DEMO: Testimonial[] = [
  {
    _id: '1',
    patientName: 'Prashansa Meyn (Odense, Denmark)',
    review: 'I visited Kayal Dental Clinic where Dr. Sahana treated me for multiple root canals, crown placements, and a tooth extraction which was absolutely painless. Before the treatment, I had serious difficulty chewing solid foods, and now I can comfortably eat any food! The entire team at Kayal Dental was extremely empathetic, welcoming, and even adjusted appointment timings to fit my vacation schedule. A heartfelt thank you to Dr. Sahana and the whole team!',
    rating: 5,
    status: 'active',
    createdAt: ''
  },
  {
    _id: '2',
    patientName: 'Tony',
    review: 'I work in Denmark and came to Kayal Dental Clinic for dental checkups and treatments after my wife had an amazing experience with Dr. Sahana. Dr. Sahana, Dr. Usha, and Dr. Bhaskar performed my root canal procedures in a very gentle and completely painless manner. We are all extremely happy with the results. I highly recommend Kayal Dental Clinic for international patients from anywhere in the world!',
    rating: 5,
    status: 'active',
    createdAt: ''
  },
];

interface VideoItem {
  id: string;
  name: string;
  location: string;
  tag: string;
  videoSrc: string;
  stars: number;
  message?: string;
  isUserSubmitted?: boolean;
}

const REAL_VIDEOS: VideoItem[] = [
  {
    id: 'static_1',
    name: 'Prashansa Meyn',
    location: 'International Patient',
    tag: 'Root Canals & Crowns',
    videoSrc: SITE_VIDEOS.review4,
    stars: 5,
  },
  {
    id: 'static_2',
    name: 'Tony',
    location: 'International Patient',
    tag: 'Root Canal & Checkup',
    videoSrc: SITE_VIDEOS.review3,
    stars: 5,
  },
  {
    id: 'static_3',
    name: 'Anitha',
    location: 'International Patient',
    tag: 'Dental Implants & Smile',
    videoSrc: SITE_VIDEOS.clientReview1,
    stars: 5,
  },
  {
    id: 'static_4',
    name: 'Marcus Tan',
    location: 'International Patient',
    tag: 'Full Mouth Rehab',
    videoSrc: SITE_VIDEOS.clientReview2,
    stars: 5,
  },
];

const LONG_REVIEW = 260;

const WrittenReview: React.FC<{ t: Testimonial }> = ({ t }) => {
  const [open, setOpen] = useState(false);
  const long = t.review.length > LONG_REVIEW;
  return (
    <article className="written-review">
      <div className="written-review__stars" aria-label={`${t.rating} out of 5 stars`}>
        {Array.from({ length: t.rating }).map((_, i) => (
          <Star key={i} size={15} fill="#fbbf24" color="#fbbf24" aria-hidden="true" />
        ))}
      </div>
      <p className={`written-review__text ${long && !open ? 'is-clamped' : ''}`}>“{t.review}”</p>
      {long && (
        <button type="button" className="written-review__more" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
      <div className="written-review__name">
        <CheckCircle2 size={14} color="#25D366" aria-hidden="true" /> {t.patientName}
      </div>
    </article>
  );
};

const TestimonialsPage: React.FC = () => {
  const router = useRouter();
  const [testimonials, setTestimonials] = useState<Testimonial[] | null>(null);
  const [videoList, setVideoList] = useState<VideoItem[]>(REAL_VIDEOS);

  // Admin-managed testimonials win; demo list only when the server is unreachable.
  const list = testimonials ?? [];
  const written = list.filter(isWrittenTestimonial);
  const avg = list.length ? (list.reduce((a, t) => a + t.rating, 0) / list.length).toFixed(1) : '5.0';

  const resolveVideoUrl = (url?: string): string => {
    if (!url) return '';
    if (url.startsWith('blob:') || url.startsWith('data:')) return url;
    if (url.includes('/uploads/')) {
      const idx = url.indexOf('/uploads/');
      return url.substring(idx);
    }
    return url;
  };

  const loadAllVideos = async () => {
    try {
      const userVideos: VideoItem[] = [];
      const seenIds = new Set<string>();

      // 0. Testimonials added in Admin → Testimonials (written reviews; some have a video).
      let adminList: Testimonial[] = [];
      try {
        const r = await testimonialsAPI.getAll();
        adminList = Array.isArray(r.data?.data) ? r.data.data : [];
        setTestimonials(adminList);
      } catch {
        // Keep what is on screen; the demo list only when nothing has loaded yet.
        setTestimonials(prev => prev ?? DEMO);
      }

      // 1. Fetch published reviews directly from backend API
      try {
        const res = await feedbackAPI.getPublished();
        const serverFeedbacks = res.data?.data;
        if (Array.isArray(serverFeedbacks)) {
          for (const f of serverFeedbacks) {
            if (f.isPublishedToTestimonials && (f.videoUrl || f.videoKey)) {
              let videoSrc = '';
              if (f.videoUrl) {
                videoSrc = resolveVideoUrl(f.videoUrl);
              } else if (f.videoKey) {
                videoSrc = (await getVideoBlobUrl(f.videoKey)) || '';
              }

              if (videoSrc) {
                seenIds.add(f._id);
                userVideos.push({
                  id: f._id,
                  name: f.name,
                  location: 'Verified Patient',
                  tag: f.subject || 'Patient Review',
                  videoSrc: videoSrc,
                  stars: f.rating || 5,
                  message: f.message,
                  isUserSubmitted: true,
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn('Backend feedback fetch notice for testimonials:', err);
      }

      // 2. Also check local published videos fallback (for offline or local IndexedDB)
      try {
        const published = getPublishedVideos();
        for (const pub of published) {
          if (!seenIds.has(pub._id) && !seenIds.has(pub.feedbackId)) {
            let blobUrl = '';
            if (pub.videoUrl) {
              blobUrl = resolveVideoUrl(pub.videoUrl);
            } else if (pub.videoKey) {
              blobUrl = (await getVideoBlobUrl(pub.videoKey)) || '';
            }

            if (blobUrl) {
              seenIds.add(pub._id);
              userVideos.push({
                id: pub._id,
                name: pub.patientName,
                location: pub.location || 'Verified Patient Review',
                tag: pub.tag || 'Patient Feedback',
                videoSrc: blobUrl,
                stars: pub.rating || 5,
                message: pub.message,
                isUserSubmitted: true,
              });
            }
          }
        }
      } catch (err) {
        console.warn('Local published videos check:', err);
      }

      // 3. Video testimonials added in the admin panel.
      const seenSrc = new Set(userVideos.map(v => v.videoSrc));
      for (const t of adminList) {
        const src = testimonialVideoUrl(t);
        if (!src || seenSrc.has(src)) continue;
        seenSrc.add(src);
        userVideos.push({
          id: 't_' + t._id,
          name: t.patientName,
          location: 'Verified Patient',
          tag: 'Patient Review',
          videoSrc: src,
          stars: t.rating || 5,
          message: t.review,
          isUserSubmitted: true,
        });
      }

      const combined = [...userVideos, ...REAL_VIDEOS];
      const key = (l: VideoItem[]) => l.map(v => `${v.id}|${v.videoSrc}`).join(',');
      setVideoList(prev => (key(prev) === key(combined) ? prev : combined));
    } catch (err) {
      console.error('Failed to load published videos:', err);
      setVideoList(REAL_VIDEOS);
    }
  };

  useEffect(() => {
    loadAllVideos(); // also loads the written testimonials

    // Refresh when the visitor returns to this tab (no constant background polling).
    const onVisible = () => { if (document.visibilityState === 'visible') loadAllVideos(); };
    document.addEventListener('visibilitychange', onVisible);

    window.addEventListener('storage', loadAllVideos);
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('kayal_live_sync');
      bc.onmessage = () => loadAllVideos();
    } catch { }

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', loadAllVideos);
      if (bc) bc.close();
    };
  }, []);

  // Carousel state for Patient Reviews & Stories (Section 2)
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [isMobileScreen, setIsMobileScreen] = useState(false);
  const [isTabletScreen, setIsTabletScreen] = useState(false);

  // Carousel state for Review Videos (Section 4)
  const [reviewSlide, setReviewSlide] = useState(0);
  const [isReviewHovered, setIsReviewHovered] = useState(false);
  const [visibleCount, setVisibleCount] = useState(3);
  const [showReviewLeft, setShowReviewLeft] = useState(false);
  const [showReviewRight, setShowReviewRight] = useState(false);
  const reviewLeftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reviewRightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reviewTouchStart, setReviewTouchStart] = useState<number | null>(null);
  const [reviewTouchEnd, setReviewTouchEnd] = useState<number | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setIsMobileScreen(window.innerWidth < 640);
      setIsTabletScreen(window.innerWidth >= 640 && window.innerWidth < 1024);
      if (window.innerWidth < 640) {
        setVisibleCount(1);
      } else if (window.innerWidth < 1024) {
        setVisibleCount(2);
      } else {
        setVisibleCount(3);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const maxReviewSlide = Math.max(0, videoList.length - visibleCount);

  const triggerReviewLeft = () => {
    setShowReviewLeft(true);
    setShowReviewRight(false);
    if (reviewLeftTimer.current) clearTimeout(reviewLeftTimer.current);
    if (reviewRightTimer.current) clearTimeout(reviewRightTimer.current);
    reviewLeftTimer.current = setTimeout(() => setShowReviewLeft(false), 1800);
  };

  const triggerReviewRight = () => {
    setShowReviewRight(true);
    setShowReviewLeft(false);
    if (reviewRightTimer.current) clearTimeout(reviewRightTimer.current);
    if (reviewLeftTimer.current) clearTimeout(reviewLeftTimer.current);
    reviewRightTimer.current = setTimeout(() => setShowReviewRight(false), 1800);
  };

  const handleReviewPrev = () => {
    setReviewSlide((prev) => (prev <= 0 ? maxReviewSlide : prev - 1));
    triggerReviewLeft();
  };

  const handleReviewNext = () => {
    setReviewSlide((prev) => (prev >= maxReviewSlide ? 0 : prev + 1));
    triggerReviewRight();
  };

  const reviewWheelThrottleRef = useRef<number>(0);
  const handleReviewWheel = (e: React.WheelEvent) => {
    const isHorizontal = Math.abs(e.deltaX) >= Math.abs(e.deltaY);
    const delta = isHorizontal ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 12) return;

    const now = Date.now();
    if (delta > 0) {
      triggerReviewRight();
      if (now - reviewWheelThrottleRef.current > 450) {
        reviewWheelThrottleRef.current = now;
        handleReviewNext();
      }
    } else {
      triggerReviewLeft();
      if (now - reviewWheelThrottleRef.current > 450) {
        reviewWheelThrottleRef.current = now;
        handleReviewPrev();
      }
    }
  };

  const handleReviewTouchStart = (e: React.TouchEvent) => {
    setReviewTouchEnd(null);
    setReviewTouchStart(e.targetTouches[0].clientX);
  };

  const handleReviewTouchMove = (e: React.TouchEvent) => {
    const currentX = e.targetTouches[0].clientX;
    setReviewTouchEnd(currentX);
    if (reviewTouchStart !== null) {
      const diff = reviewTouchStart - currentX;
      if (diff > 15) {
        triggerReviewRight();
      } else if (diff < -15) {
        triggerReviewLeft();
      }
    }
  };

  // Section 4 Mouse Drag & Tracking
  const [isReviewMouseDown, setIsReviewMouseDown] = useState(false);
  const [reviewDragStartX, setReviewDragStartX] = useState<number | null>(null);
  const [reviewDragOffset, setReviewDragOffset] = useState(0);

  const handleReviewMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setReviewDragStartX(e.clientX);
    setIsReviewMouseDown(true);
    setReviewDragOffset(0);
  };

  const handleReviewMouseMove = (e: React.MouseEvent) => {
    if (!isReviewMouseDown || reviewDragStartX === null) return;
    const diff = reviewDragStartX - e.clientX;
    setReviewDragOffset(diff);
    if (diff > 12) {
      triggerReviewRight();
    } else if (diff < -12) {
      triggerReviewLeft();
    }
  };

  const handleReviewMouseUp = () => {
    if (isReviewMouseDown && reviewDragStartX !== null) {
      if (reviewDragOffset > 45) {
        handleReviewNext();
      } else if (reviewDragOffset < -45) {
        handleReviewPrev();
      }
    }
    setIsReviewMouseDown(false);
    setReviewDragStartX(null);
    setReviewDragOffset(0);
  };

  const handleReviewMouseLeave = () => {
    if (isReviewMouseDown) {
      handleReviewMouseUp();
    }
    setIsReviewHovered(false);
  };

  const handleReviewTouchEnd = () => {
    if (reviewTouchStart !== null && reviewTouchEnd !== null) {
      const distance = reviewTouchStart - reviewTouchEnd;
      if (distance > 40) {
        handleReviewNext();
      } else if (distance < -40) {
        handleReviewPrev();
      }
    }
  };

  useEffect(() => {
    if (isReviewHovered || maxReviewSlide <= 0) return;
    const timer = setInterval(() => {
      setReviewSlide((prev) => (prev >= maxReviewSlide ? 0 : prev + 1));
    }, 3500);
    return () => clearInterval(timer);
  }, [isReviewHovered, maxReviewSlide]);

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
    setActiveVideoIdx((prev) => (prev - 1 + videoList.length) % videoList.length);
    triggerLeftIcon();
  };

  const handleNextSlide = () => {
    setActiveVideoIdx((prev) => (prev + 1) % videoList.length);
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

  // Auto-scroll for Video Reviews (pauses on hover or video play)
  useEffect(() => {
    if (isHovered || isPlayingVideo || videoList.length <= 1) return;
    const timer = setInterval(() => {
      setActiveVideoIdx((prev) => (prev + 1) % videoList.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isHovered, isPlayingVideo, videoList.length]);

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

      {/* ── Video Reviews Section ── */}
      <section id="reviews" className="section" style={{ background: '#ffffff' }}>
        <div className="container">
          <div className="text-center" style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div className="badge badge-cyan" style={{ marginBottom: '0.75rem', display: 'inline-flex' }}>Verified Reviews</div>
            <h2 className="section-title">Patient Reviews &amp; Stories</h2>
            <p style={{ color: 'var(--gray-600)', maxWidth: '600px', margin: '0.5rem auto 0' }}>
              Watch real patient video testimonials from Denmark, Singapore, and across the globe.
            </p>
          </div>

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
                {(isMobileScreen ? [0] : isTabletScreen ? [0, 1] : [0, 1, 2]).map((offset) => {
                  const itemIndex = (activeVideoIdx + offset) % videoList.length;
                  const v = videoList[itemIndex];
                  if (!v) return null;
                  return (
                    <motion.div
                      key={`${itemIndex}-${offset}`}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                      className={`testimonials-page__card ${v.isUserSubmitted ? 'testimonials-page__card--highlight' : ''}`}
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
                          <span className="testimonials-page__card-tag">
                            {v.tag}
                          </span>
                        </div>

                        <div>
                          <div className="testimonials-page__card-name">{v.name}</div>
                          <div className="testimonials-page__card-location">
                            <CheckCircle2 size={12} color="#25D366" /> {v.location}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Slider Dots */}
            {videoList.length > 1 && (
              <div className="testimonials-page__dots">
                {videoList.map((_, i) => (
                  <button
                    key={i}
                    className={`testimonials-page__dot ${i === activeVideoIdx ? 'testimonials-page__dot--active' : ''}`}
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
        </div>
      </section>




      {/* ── Dedicated Patient Feedback & Stats Section (Right after Reviews) ── */}
      <section id="feedback" className="section" style={{ background: 'linear-gradient(135deg, #350d58 0%, #451271 50%, #240840 100%)', padding: '3.5rem 0', color: '#ffffff' }}>
        <div className="container" style={{ maxWidth: '1000px', margin: '0 auto', textAlign: 'center' }}>
          <div style={{ marginBottom: '2.5rem' }}>
            <div className="badge badge-white" style={{ marginBottom: '0.75rem', display: 'inline-flex' }}>Patient Feedback</div>
            <h2 className="section-title text-white" style={{ color: '#ffffff', margin: '0 auto 0.5rem auto', textAlign: 'center' }}>
              Trusted Quality &amp; <span style={{ whiteSpace: 'nowrap' }}>Patient Satisfaction</span>
            </h2>
            <p style={{ color: 'rgba(255,255,255,0.85)', maxWidth: '620px', margin: '0.5rem auto 0', fontSize: '0.95rem' }}>
              Our commitment to painless treatments and world-class dental care reflects in every smile we create.
            </p>
          </div>

          <div className="testimonials-stats-row">
            <div className="testimonials-stat-col">
              <div className="testimonials-stat-num">{avg}</div>
              <div className="testimonials-stat-stars">
                {[1, 2, 3, 4, 5].map(i => <Star key={i} size={15} fill="#24E0E1" color="#24E0E1" />)}
              </div>
              <div className="testimonials-stat-label">Average Patient Rating</div>
            </div>

            <div className="testimonials-stat-col">
              <div className="testimonials-stat-num">5,000+</div>
              <div className="testimonials-stat-label">Happy Smiles Transformed</div>
            </div>

            <div className="testimonials-stat-col">
              <div className="testimonials-stat-num">100%</div>
              <div className="testimonials-stat-label">Pain-free &amp; Gentle Care</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Video Reviews Section (YouTube-Style Sliding Carousel) ── */}
      <section id="videos" className="section" style={{ background: '#f8fafc', overflow: 'hidden' }}>
        <div className="container">
          <div className="text-center" style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div className="badge badge-purple" style={{ marginBottom: '0.75rem', display: 'inline-flex' }}>Video Stories</div>
            <h2 className="section-title">Review Videos</h2>
            <p style={{ color: 'var(--gray-600)', maxWidth: '600px', margin: '0.5rem auto 0' }}>
              Watch our international patients share their complete dental journey and smile results.
            </p>
          </div>

          {/* Auto-sliding Carousel Container with Mouse Drag & Tracking */}
          <div
            className={`video-auto-slider-container ${isReviewMouseDown ? 'is-dragging' : ''}`}
            onMouseEnter={() => setIsReviewHovered(true)}
            onMouseLeave={handleReviewMouseLeave}
            onMouseDown={handleReviewMouseDown}
            onMouseMove={handleReviewMouseMove}
            onMouseUp={handleReviewMouseUp}
            onWheel={handleReviewWheel}
            onTouchStart={handleReviewTouchStart}
            onTouchMove={handleReviewTouchMove}
            onTouchEnd={handleReviewTouchEnd}
            style={{
              cursor: isReviewMouseDown ? 'grabbing' : 'grab',
              userSelect: isReviewMouseDown ? 'none' : 'auto', WebkitUserSelect: isReviewMouseDown ? 'none' : 'auto',
            }}
          >
            {/* Left Sliding Icon – shows strictly on manual left scroll/swipe/drag */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleReviewPrev();
                e.currentTarget.blur();
              }}
              className={`slider-nav-btn slider-nav-btn--prev ${showReviewLeft ? 'is-visible' : ''}`}
              aria-label="Previous Review Video"
            >
              <ChevronLeft size={25} strokeWidth={2.8} />
            </button>

            {/* Right Sliding Icon – shows strictly on manual right scroll/swipe/drag */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleReviewNext();
                e.currentTarget.blur();
              }}
              className={`slider-nav-btn slider-nav-btn--next ${showReviewRight ? 'is-visible' : ''}`}
              aria-label="Next Review Video"
            >
              <ChevronRight size={25} strokeWidth={2.8} />
            </button>

            {/* Overflow Hidden Track Wrap */}
            <div className="video-auto-slider-wrap">
              <div
                className="video-auto-slider-track"
                style={{
                  transform: (isReviewMouseDown && reviewDragOffset !== 0)
                    ? `translateX(calc(-${reviewSlide * (100 / visibleCount)}% - ${reviewDragOffset}px))`
                    : `translateX(-${reviewSlide * (100 / visibleCount)}%)`,
                  transition: (isReviewMouseDown && reviewDragOffset !== 0)
                    ? 'none'
                    : 'transform 0.6s cubic-bezier(0.25, 1, 0.5, 1)',
                }}
              >
                {videoList.map((v, i) => (
                  <div
                    key={v.id || i}
                    className="video-auto-slider-item"
                    style={{ flex: `0 0 ${100 / visibleCount}%` }}
                  >
                    <div className="video-slider-card">
                      <div className="video-slider-iframe-wrap">
                        <video
                          src={v.videoSrc}
                          poster={videoPoster(v.videoSrc)}
                          autoPlay
                          loop
                          muted
                          playsInline
                          controls
                          className="video-slider-video"
                        />
                      </div>
                      <div className="video-slider-meta">
                        <span className="video-slider-name">{v.name} · {v.location}</span>
                        <span className="video-slider-tag">{v.tag}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pagination Dots */}
            <div className="slider-dots">
              {Array.from({ length: maxReviewSlide + 1 }).map((_, idx) => (
                <button
                  key={idx}
                  className={`slider-dot ${reviewSlide === idx ? 'slider-dot--active' : ''}`}
                  onClick={() => setReviewSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Written reviews (added in Admin → Testimonials) ── */}
      {written.length > 0 && (
        <section id="written-reviews" className="section written-reviews">
          <div className="container">
            <div style={{ textAlign: 'center', marginBottom: '2.25rem' }}>
              <div className="badge badge-purple" style={{ marginBottom: '0.75rem', display: 'inline-flex' }}>Patient Reviews</div>
              <h2 className="section-title">In Our Patients’ Words</h2>
              <p style={{ color: 'var(--gray-600)', maxWidth: '600px', margin: '0.5rem auto 0' }}>
                Reviews our patients wrote about their treatment at Kayal Dental Care.
              </p>
            </div>
            <div className="written-reviews__grid">
              {written.map(t => <WrittenReview key={t._id} t={t} />)}
            </div>
          </div>
        </section>
      )}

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
