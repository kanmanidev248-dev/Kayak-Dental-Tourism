'use client';

import React, { useState, useRef } from 'react';
import { MapPin, Phone, Mail, Clock, Send, CheckCircle, Video, X, Star, Loader2, CheckCircle2, ExternalLink, Globe } from 'lucide-react';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import { appointmentsAPI, feedbackAPI } from '@/lib/api';
import {
  COUNTRY_PHONE_LIST,
  getCountryConfig,
  validatePhoneNumber,
  validateEmail,
  validateFullName,
} from '@/lib/phoneValidation';
import '@/styles/ContactPage.css';

const ContactPage: React.FC = () => {
  const [form, setForm] = useState({ name: '', phone: '', email: '', subject: '', message: '' });
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [selectedCountry, setSelectedCountry] = useState('India');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const branches = [
    {
      id: 'ramanathapuram' as const,
      name: 'Ramanathapuram Clinic',
      badge: 'Main Road Branch',
      phone: '+91 93611 96419',
      phoneHref: 'tel:+919361196419',
      address: 'Kayal Dental Care, 2nd floor, DHL building, 1852/2, Trichy Rd, Olymbus, Ramasamy Nagar, Ramanathapuram, Coimbatore, Tamil\u00A0Nadu\u00A0641045',
      shortAddress: '2nd floor, DHL building, 1852/2, Trichy Rd, Olymbus, Ramasamy Nagar, Ramanathapuram, Coimbatore, Tamil\u00A0Nadu\u00A0641045',
      mapEmbedUrl: 'https://maps.google.com/maps?q=Kayal%20Dental%20Care%20Ramanathapuram&t=&z=17&ie=UTF8&iwloc=&output=embed',
      googleMapsUrl: 'https://www.google.com/maps/place/Kayal+Dental+Care+Ramanathapuram/@10.9977286,76.9920011,17z/data=!4m6!3m5!1s0x3ba8590003ed3fd7:0x3a4217cf87d888b9!8m2!3d10.9977286!4d76.994576!16s%2Fg%2F11z_fty_5h',
      googlePageUrl: 'https://www.google.com/search?q=Kayal+Dental+Care+Ramanathapuram',
      whatsappUrl: 'https://wa.me/919361196419?text=Hello%20Kayal%20Dental%20Care%20Ramanathapuram',
    },
  ];

  const currentBranch = branches[0];

  // Video upload & progress states
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoThumbnail, setVideoThumbnail] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoPlaybackError, setVideoPlaybackError] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [videoUploadFailed, setVideoUploadFailed] = useState<boolean>(false);
  // The upload in progress (cleared when it finishes) and a counter that makes the result of an
  // upload for a video the visitor has since removed or replaced be ignored.
  const videoUploadPromiseRef = useRef<Promise<string | null> | null>(null);
  const uploadIdRef = useRef(0);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const countryConfig = getCountryConfig(selectedCountry);
  const maxPhoneDigits = Math.max(...(countryConfig.digitLengths || [10]));

  const generateVideoThumbnail = (file: File): Promise<string | null> => {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      video.preload = 'metadata';
      video.src = url;
      video.muted = true;
      video.playsInline = true;

      const cleanup = () => {
        URL.revokeObjectURL(url);
      };

      video.onloadeddata = () => {
        try {
          video.currentTime = Math.min(0.2, (video.duration || 1) / 2);
        } catch {
          // fallback
        }
      };

      video.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth || 480;
          canvas.height = video.videoHeight || 270;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const thumb = canvas.toDataURL('image/jpeg', 0.8);
            cleanup();
            resolve(thumb);
            return;
          }
        } catch {
          // fallback
        }
        cleanup();
        resolve(null);
      };

      video.onerror = () => {
        cleanup();
        resolve(null);
      };

      setTimeout(() => {
        cleanup();
        resolve(null);
      }, 2500);
    });
  };

  const validateAll = () => {
    const e: Record<string, string> = {};
    const nameRes = validateFullName(form.name);
    if (!nameRes.isValid && nameRes.error) e.name = nameRes.error;

    const phoneRes = validatePhoneNumber(form.phone, selectedCountry);
    if (!phoneRes.isValid && phoneRes.error) e.phone = phoneRes.error;

    const emailRes = validateEmail(form.email);
    if (!emailRes.isValid && emailRes.error) e.email = emailRes.error;

    if (!form.message.trim()) e.message = 'Message is required (at least 5 characters).';
    else if (form.message.trim().length < 5) e.message = 'Please provide more details in your message.';

    if (!videoFile) e.video = 'Please upload a feedback video.';

    return e;
  };

  const isFormValid = Boolean(
    form.name.trim().length >= 2 &&
    validateFullName(form.name).isValid &&
    form.phone.trim().length >= 7 &&
    validatePhoneNumber(form.phone, selectedCountry).isValid &&
    form.email.trim().length > 0 &&
    validateEmail(form.email).isValid &&
    form.message.trim().length >= 5 &&
    !!videoFile
  );

  const validateSingleField = (name: string, value: string, country = selectedCountry) => {
    switch (name) {
      case 'name':
        return validateFullName(value).error || '';
      case 'phone':
        return validatePhoneNumber(value, country).error || '';
      case 'email':
        return validateEmail(value).error || '';
      case 'message':
        if (!value.trim()) return 'Message is required.';
        if (value.trim().length < 5) return 'Please provide more details in your message.';
        return '';
      default:
        return '';
    }
  };

  /**
   * Upload the chosen video to the server. Resolves to its URL, or null when the upload failed:
   * the reason is then shown under the video with a "Try again" button. The video is required,
   * so the message is only sent once this has succeeded.
   */
  const startVideoPreUpload = (file: File): Promise<string | null> => {
    const uploadId = ++uploadIdRef.current;
    const isCurrent = () => uploadIdRef.current === uploadId;
    setIsUploadingVideo(true);
    setVideoUploadFailed(false);
    setVideoError(null);
    setUploadProgress(0);
    setUploadStatus('Uploading video...');

    const p = (async () => {
      try {
        const fd = new FormData();
        fd.append('files', file);
        const res = await appointmentsAPI.uploadAttachments(fd, (percent) => {
          if (!isCurrent()) return;
          // Hold at 99% until the server has stored the file.
          setUploadProgress(Math.min(percent, 99));
          setUploadStatus(percent < 100 ? `Uploading video (${percent}%)...` : 'Saving video...');
        });
        const url: string | undefined = res.data?.files?.[0]?.url;
        if (!url) throw new Error('The server did not return a link for the video.');
        if (isCurrent()) {
          setUploadedVideoUrl(url);
          setUploadProgress(100);
          setUploadStatus('Video uploaded');
        }
        return isCurrent() ? url : null;
      } catch (err: any) {
        if (isCurrent()) {
          setVideoUploadFailed(true);
          setUploadProgress(0);
          setUploadStatus('');
          setVideoError(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'You seem to be offline, so the video could not be uploaded. Check your connection and tap "Try again".'
              : err?.response?.data?.message ||
                  (err?.response?.status === 413
                    ? 'This video is too large to upload. Please choose a shorter or smaller video.'
                    : 'The video could not be uploaded. Please tap "Try again", or choose a smaller video.')
          );
        }
        return null;
      } finally {
        if (isCurrent()) {
          setIsUploadingVideo(false);
          videoUploadPromiseRef.current = null;
        }
      }
    })();

    videoUploadPromiseRef.current = p;
    return p;
  };

  const handleVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setVideoError(null);
    setVideoPlaybackError(false);
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate that the file is a video format
    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|3gp|flv|wmv|ogv|ts)$/i.test(file.name);
    if (!isVideo) {
      setVideoError('Please select a valid video file (MP4, WebM, MOV, MKV, AVI, etc.).');
      return;
    }

    // Check file size (max 50 MB)
    if (file.size > 50 * 1024 * 1024) {
      setVideoError('This video is larger than 50 MB. Please choose a shorter or smaller video.');
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(file);
    const objUrl = URL.createObjectURL(file);
    setVideoPreviewUrl(objUrl);
    setUploadedVideoUrl(null);
    setVideoThumbnail(null);
    setErrors(p => ({ ...p, video: '' }));

    // Start uploading straight away, while the visitor fills in the rest of the form.
    startVideoPreUpload(file);

    // Try to auto-generate thumbnail poster
    try {
      const thumb = await generateVideoThumbnail(file);
      if (thumb) {
        setVideoThumbnail(thumb);
      }
    } catch {
      // ignore
    }
  };

  const handleRemoveVideo = () => {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setVideoThumbnail(null);
    setVideoPlaybackError(false);
    setVideoError(null);
    setUploadedVideoUrl(null);
    setIsUploadingVideo(false);
    setVideoUploadFailed(false);
    setUploadProgress(0);
    setUploadStatus('');
    uploadIdRef.current++; // ignore the result of an upload still running
    videoUploadPromiseRef.current = null;
    if (videoInputRef.current) {
      videoInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, phone: true, email: true, message: true, video: true });
    const errs = validateAll();
    if (Object.keys(errs).length || !videoFile) { setErrors(errs); return; }
    setErrors(prev => ({ ...prev, submit: '' }));
    setLoading(true);

    const phoneResult = validatePhoneNumber(form.phone, selectedCountry);
    const fullPhone = phoneResult.formatted || `${countryConfig.code} ${form.phone.trim()}`;

    try {
      // 1. The video is required: wait for the upload that is running, or try once more if it failed.
      let videoUrl = uploadedVideoUrl;
      if (!videoUrl && videoUploadPromiseRef.current) videoUrl = await videoUploadPromiseRef.current;
      if (!videoUrl) videoUrl = await startVideoPreUpload(videoFile);
      if (!videoUrl) {
        setErrors(prev => ({
          ...prev,
          submit: 'Your video could not be uploaded, so the message has not been sent yet. Please try again, choose a smaller video, or reach us on WhatsApp.',
        }));
        return;
      }

      // 2. The message, with the link to the uploaded video.
      const newFeedback = {
        name: form.name,
        phone: fullPhone,
        email: form.email,
        subject: form.subject || 'General Inquiry',
        message: form.message,
        rating: rating > 0 ? rating : 5,
        videoUrl,
        videoName: videoFile.name,
        videoSize: (videoFile.size / (1024 * 1024)).toFixed(1) + ' MB',
      };
      // 3. Send to the backend. Only show "sent" if the clinic actually received the message.
      try {
        await feedbackAPI.create(newFeedback);
      } catch (apiErr: any) {
        setErrors(prev => ({
          ...prev,
          submit:
            apiErr?.response?.data?.message ||
            'We could not send your message right now. Please check your connection and try again, or reach us on WhatsApp.',
        }));
        return;
      }

      // 5. Broadcast instant sync to all open admin tabs/windows
      try {
        const bc = new BroadcastChannel('kayal_live_sync');
        bc.postMessage({ type: 'NEW_FEEDBACK', name: form.name, timestamp: Date.now() });
        bc.close();
      } catch { }

      // The server emails a receipt to the visitor and a notice to the clinic.
      setSent(true);
    } catch {
      setErrors(prev => ({ ...prev, submit: 'Something went wrong while sending your message. Please try again.' }));
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;

    // Strict digit restriction for phone field
    if (name === 'phone') {
      const digitsOnly = value.replace(/\D/g, '').slice(0, maxPhoneDigits);
      setForm(p => ({ ...p, phone: digitsOnly }));
      if (touched.phone || errors.phone) {
        const err = validateSingleField('phone', digitsOnly, selectedCountry);
        setErrors(p => ({ ...p, phone: err }));
      }
      return;
    }

    setForm(p => ({ ...p, [name]: value }));
    if (touched[name] || errors[name]) {
      const err = validateSingleField(name, value);
      setErrors(p => ({ ...p, [name]: err }));
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setTouched(p => ({ ...p, [name]: true }));
    const err = validateSingleField(name, value);
    setErrors(p => ({ ...p, [name]: err }));
  };

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCountry = e.target.value;
    setSelectedCountry(newCountry);
    const newConfig = getCountryConfig(newCountry);
    const newMaxDigits = Math.max(...(newConfig.digitLengths || [10]));
    const truncatedPhone = form.phone.slice(0, newMaxDigits);
    setForm(p => ({ ...p, phone: truncatedPhone }));
    if (truncatedPhone.trim()) {
      const err = validateSingleField('phone', truncatedPhone, newCountry);
      setErrors(p => ({ ...p, phone: err }));
    }
  };

  return (
    <div className="contact-page">
      {/* Header / Hero Section */}
      <div className="contact-hero">
        <div className="contact-hero-bg" />
        <div className="container" style={{ position: 'relative', zIndex: 2, textAlign: 'left' }}>
          <div className="badge badge-white" style={{ marginBottom: '1rem', display: 'inline-flex' }}>Contact Us</div>
          <h1 className="section-title text-white" style={{ textAlign: 'left', margin: '0 0 0.75rem 0' }}>Get in Touch</h1>
          <p style={{ color: 'rgba(255,255,255,0.9)', marginTop: '0', textAlign: 'left', maxWidth: '620px', fontSize: '1.1rem', lineHeight: 1.6 }}>We'd love to hear from you. Reach out and our dental team will respond promptly.</p>
        </div>
      </div>

      <section className="section">
        <div className="container">
          <div className="contact-grid">
            {/* Info */}
            <div id="details" className="contact-info-col" style={{ scrollMarginTop: '110px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem' }}>
                <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--purple-700)', margin: 0 }}>Clinic Location &amp; Contact</h2>
                <span className="contact-branch-pill">Ramanathapuram, Coimbatore</span>
              </div>

              {/* Clinic Info Card */}
              <div id="locations" className="contact-branch-card" style={{ scrollMarginTop: '110px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--purple-800)', margin: '0 0 0.25rem 0' }}>
                      {currentBranch.name}
                    </h3>
                    <span style={{ fontSize: '0.78rem', color: 'var(--purple-600)', background: 'var(--purple-50)', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 600 }}>
                      {currentBranch.badge}
                    </span>
                  </div>
                  <a
                    href={currentBranch.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                    style={{ background: '#25D366', color: '#fff', borderColor: '#25D366', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
                  >
                    <WhatsAppIcon size={14} color="#fff" /> Chat on WhatsApp
                  </a>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '0.9rem' }}>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--purple-50)', border: '1px solid var(--purple-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)', flexShrink: 0 }}>
                      <MapPin size={17} />
                    </div>
                    <div>
                      <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--gray-500)', margin: '0 0 0.15rem 0' }}>Address</p>
                      <p style={{ fontSize: '0.86rem', color: 'var(--gray-800)', margin: 0, lineHeight: 1.5 }}>{currentBranch.address}</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--purple-50)', border: '1px solid var(--purple-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)', flexShrink: 0 }}>
                      <Phone size={17} />
                    </div>
                    <div>
                      <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--gray-500)', margin: '0 0 0.15rem 0' }}>Phone / Appointments</p>
                      <a href={currentBranch.phoneHref} style={{ fontSize: '0.9rem', color: 'var(--purple-700)', fontWeight: 700, textDecoration: 'none' }}>
                        {currentBranch.phone}
                      </a>
                    </div>
                  </div>
                </div>

                <div className="contact-branch-actions">
                  <a
                    href={currentBranch.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="contact-branch-btn btn-outline-purple"
                    style={{ background: 'var(--purple-50)', color: 'var(--purple-700)', border: '1px solid var(--purple-200)' }}
                  >
                    <ExternalLink size={13} /> Open in Google Maps{"\u00A0"}↗
                  </a>
                  <a
                    href={currentBranch.googlePageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="contact-branch-btn"
                    style={{ background: 'var(--gray-50)', color: 'var(--gray-700)', border: '1px solid var(--gray-200)' }}
                  >
                    <Globe size={13} /> Google Business Profile{"\u00A0"}↗
                  </a>
                </div>
              </div>

              {/* Working Hours & Email: the 250px minimum keeps the email address on one line */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(250px, 100%), 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', background: '#fafafa', border: '1px solid var(--gray-200)', borderRadius: 12, padding: '0.85rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--cyan-50)', border: '1px solid var(--cyan-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cyan-600)', flexShrink: 0 }}>
                    <Clock size={17} />
                  </div>
                  <div>
                    <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--gray-500)', margin: '0 0 0.15rem 0' }}>Working Hours</p>
                    <p style={{ fontSize: '0.84rem', color: 'var(--gray-800)', margin: 0, fontWeight: 500, lineHeight: 1.4 }}>
                      <span style={{ whiteSpace: 'nowrap' }}>9:00 AM – 7:00 PM</span><br />
                      <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 600 }}>Open all 7 days</span>
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', background: '#fafafa', border: '1px solid var(--gray-200)', borderRadius: 12, padding: '0.85rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--purple-50)', border: '1px solid var(--purple-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)', flexShrink: 0 }}>
                    <Mail size={17} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--gray-500)', margin: '0 0 0.15rem 0' }}>Email Us</p>
                    {/* Wraps only after the "@" when the card is too narrow, never mid-word. */}
                    <a href="mailto:kayaldentalcare@gmail.com" style={{ fontSize: '0.85rem', color: 'var(--purple-700)', margin: 0, fontWeight: 600, textDecoration: 'none', overflowWrap: 'break-word' }}>
                      kayaldentalcare@<wbr />gmail.com
                    </a>
                  </div>
                </div>
              </div>

              {/* Live Interactive Google Map for Selected Branch */}
              <div id="map" className="contact-map-card" style={{ scrollMarginTop: '110px' }}>
                <iframe
                  key={currentBranch.id}
                  title={`Kayal Dental Care ${currentBranch.name} Location`}
                  width="100%"
                  height="220"
                  style={{ border: 0, display: 'block' }}
                  loading="lazy"
                  allowFullScreen
                  referrerPolicy="no-referrer-when-downgrade"
                  src={currentBranch.mapEmbedUrl}
                />
                <div className="contact-map-footer">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--gray-700)', fontWeight: 600 }}>
                    <MapPin size={15} color="#451271" style={{ color: '#451271', flexShrink: 0 }} />
                    <span>{currentBranch.shortAddress}</span>
                  </div>
                  <a
                    href={currentBranch.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline-purple btn-sm"
                    style={{ fontSize: '0.78rem', padding: '0.35rem 0.85rem' }}
                  >
                    Open in Google Maps{"\u00A0"}↗
                  </a>
                </div>
              </div>
            </div>

            {/* Form */}
            <div id="enquiry" className="contact-form-card" style={{ scrollMarginTop: '110px' }}>
              {sent ? (
                <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                  <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--cyan-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', color: 'var(--cyan-500)' }}>
                    <CheckCircle size={36} />
                  </div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--purple-700)' }}>Message Sent!</h3>
                  <p style={{ color: 'var(--gray-500)', marginTop: '0.5rem' }}>We'll get back to you within 24 hours.</p>
                  <button className="btn btn-purple" style={{ marginTop: '1.5rem' }} onClick={() => { setSent(false); setRating(0); handleRemoveVideo(); }}>Send Another</button>
                </div>
              ) : (
                <>
                  <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--gray-800)', marginBottom: '1.5rem' }}>Send Us a Message</h2>
                  <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }} noValidate>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem', width: '100%' }}>
                      <div className="form-group">
                        <label className="form-label">Full Name *</label>
                        <input
                          className={`form-input ${errors.name ? 'error' : ''}`}
                          name="name"
                          placeholder="Your full name"
                          value={form.name}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          maxLength={60}
                          required
                        />
                        {errors.name && <span className="form-error">{errors.name}</span>}
                      </div>

                      <div className="form-group">
                        <label className="form-label"><Phone size={14} /> Phone / WhatsApp *</label>
                        <div className="contact-phone-group">
                          <select
                            value={selectedCountry}
                            onChange={handleCountryChange}
                            className="form-input contact-phone-select"
                            aria-label="Country Code"
                          >
                            {COUNTRY_PHONE_LIST.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.flag} {c.code} ({c.country})
                              </option>
                            ))}
                          </select>
                          <input
                            className={`form-input ${errors.phone ? 'error' : ''}`}
                            name="phone"
                            type="tel"
                            placeholder={countryConfig.placeholder}
                            value={form.phone}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            maxLength={maxPhoneDigits}
                            required
                            style={{ flex: 1, minWidth: 0 }}
                          />
                        </div>
                        {errors.phone && <span className="form-error" style={{ marginTop: '0.2rem', display: 'block' }}>{errors.phone}</span>}
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label"><Mail size={14} /> Email *</label>
                      <input
                        className={`form-input ${errors.email ? 'error' : ''}`}
                        name="email"
                        type="email"
                        placeholder="your@email.com"
                        value={form.email}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        required
                      />
                      {errors.email && <span className="form-error">{errors.email}</span>}
                    </div>

                    <div className="form-group">
                      <label className="form-label">Subject</label>
                      <input className="form-input" name="subject" placeholder="How can we help?" value={form.subject} onChange={handleChange} />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Message *</label>
                      <textarea
                        className={`form-input ${errors.message ? 'error' : ''}`}
                        name="message"
                        rows={4}
                        placeholder="Tell us more..."
                        value={form.message}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        maxLength={3000}
                        required
                      />
                      {errors.message && <span className="form-error">{errors.message}</span>}
                    </div>

                    {/* Interactive Star Rating Selector */}
                    <div className="form-group">
                      <label className="form-label" style={{ marginBottom: '0.4rem' }}>
                        Rate Your Experience <span style={{ fontSize: '0.8rem', color: 'var(--gray-500)', fontWeight: 'normal' }}>(Optional)</span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              className="contact-star-btn"
                              onClick={() => setRating(star)}
                              onMouseEnter={() => setHoverRating(star)}
                              onMouseLeave={() => setHoverRating(0)}
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '4px 2px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                transition: 'transform 0.15s ease',
                                transform: (hoverRating || rating) >= star ? 'scale(1.15)' : 'scale(1)',
                              }}
                              aria-label={`${star} star rating`}
                            >
                              <Star
                                size={26}
                                fill={(hoverRating || rating) >= star ? '#f59e0b' : '#e2e8f0'}
                                color={(hoverRating || rating) >= star ? '#d97706' : '#cbd5e1'}
                              />
                            </button>
                          ))}
                        </div>
                        <span style={{ fontSize: '0.88rem', fontWeight: 700, color: (hoverRating || rating) === 0 ? 'var(--gray-500)' : 'var(--purple-700)' }}>
                          {(hoverRating || rating) === 0 && <span style={{ fontWeight: 500 }}>(Tap to rate)</span>}
                          {(hoverRating || rating) === 5 && '5/5 (Excellent)'}
                          {(hoverRating || rating) === 4 && '4/5 (Very Good)'}
                          {(hoverRating || rating) === 3 && '3/5 (Good)'}
                          {(hoverRating || rating) === 2 && '2/5 (Fair)'}
                          {(hoverRating || rating) === 1 && '1/5 (Poor)'}
                        </span>
                      </div>
                    </div>

                    {/* Patient Feedback Video Upload Field */}
                    <div className="form-group">
                      <label className="form-label" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Video size={15} color="#451271" />
                          <span>Feedback Video *</span>
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#0ea5e9', fontWeight: 600 }}>Any video from your phone or camera (up to 50 MB)</span>
                      </label>

                      <input
                        ref={videoInputRef}
                        type="file"
                        accept="video/*, .mp4, .webm, .mov, .m4v, .mkv, .avi, .3gp, .flv, .wmv, .ogv, .ts"
                        style={{ display: 'none' }}
                        onChange={handleVideoChange}
                      />

                      {!videoPreviewUrl ? (
                        <button
                          type="button"
                          onClick={() => videoInputRef.current?.click()}
                          aria-describedby={errors.video ? 'contact-video-error' : undefined}
                          style={{
                            width: '100%',
                            font: 'inherit',
                            border: `2px dashed ${errors.video && touched.video ? '#ef4444' : '#cbd5e1'}`,
                            borderRadius: '12px',
                            padding: '1.25rem 1rem',
                            textAlign: 'center',
                            cursor: 'pointer',
                            background: '#f8fafc',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '0.4rem',
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.borderColor = '#24E0E1';
                            e.currentTarget.style.background = '#f0fdfa';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.borderColor = errors.video && touched.video ? '#ef4444' : '#cbd5e1';
                            e.currentTarget.style.background = '#f8fafc';
                          }}
                        >
                          <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#451271' }}>
                            <Video size={20} />
                          </div>
                          <div>
                            <span style={{ fontWeight: 600, color: '#451271', fontSize: '0.9rem' }}>Click to upload feedback video</span>
                            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--gray-500)' }}>
                              Share your smile review or experience video with our doctors
                            </p>
                          </div>
                        </button>
                      ) : (
                        <div style={{
                          border: '1.5px solid #24E0E1',
                          borderRadius: '12px',
                          padding: '0.85rem',
                          background: '#f0fdfa',
                          position: 'relative'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 600, color: '#451271' }}>
                              <Video size={16} color="#24E0E1" />
                              <span style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {videoFile?.name}
                              </span>
                              {videoFile && (
                                <span style={{ fontSize: '0.75rem', color: 'var(--gray-500)', fontWeight: 'normal' }}>
                                  ({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={handleRemoveVideo}
                              disabled={loading}
                              style={{
                                background: '#fee2e2',
                                color: '#ef4444',
                                border: 'none',
                                borderRadius: '6px',
                                padding: '0.25rem 0.6rem',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <X size={14} /> Remove Video
                            </button>
                          </div>

                          <div style={{ borderRadius: '8px', overflow: 'hidden', minHeight: '160px', maxHeight: '240px', background: '#0a0515', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {!videoPlaybackError ? (
                              <video
                                key={videoPreviewUrl}
                                src={videoPreviewUrl}
                                poster={videoThumbnail || undefined}
                                controls
                                preload="auto"
                                muted
                                playsInline
                                onLoadedData={(e) => {
                                  try {
                                    if (e.currentTarget.duration && e.currentTarget.currentTime === 0) {
                                      e.currentTarget.currentTime = Math.min(0.2, e.currentTarget.duration / 2);
                                    }
                                  } catch {}
                                }}
                                onLoadedMetadata={(e) => {
                                  try {
                                    if (e.currentTarget.duration && e.currentTarget.currentTime === 0) {
                                      e.currentTarget.currentTime = Math.min(0.2, e.currentTarget.duration / 2);
                                    }
                                  } catch {}
                                }}
                                onError={() => setVideoPlaybackError(true)}
                                style={{ width: '100%', maxHeight: '240px', display: 'block', objectFit: 'contain' }}
                              />
                            ) : (
                              <div style={{
                                width: '100%',
                                padding: '2rem 1rem',
                                background: 'linear-gradient(135deg, #1c0533 0%, #2e0854 100%)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.6rem',
                                color: '#fff',
                                textAlign: 'center'
                              }}>
                                <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(36, 224, 225, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#24E0E1' }}>
                                  <Video size={24} />
                                </div>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#f8fafc' }}>{videoFile?.name}</div>
                                  <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>
                                    Video file ready • Will be processed &amp; attached to message
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Live Video Upload Progress Indicator */}
                          {videoFile && videoUploadFailed && !isUploadingVideo && (
                            <div role="alert" style={{
                              marginTop: '0.75rem',
                              background: '#fef2f2',
                              border: '1.5px solid #fecaca',
                              borderRadius: '10px',
                              padding: '0.85rem 1rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.6rem',
                            }}>
                              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#b91c1c' }}>Video not uploaded</span>
                              <button
                                type="button"
                                className="btn btn-purple"
                                style={{ padding: '0.45rem 1rem', fontSize: '0.82rem' }}
                                onClick={() => startVideoPreUpload(videoFile)}
                                disabled={loading}
                              >
                                Try again
                              </button>
                            </div>
                          )}
                          {videoFile && !videoUploadFailed && (
                            <div style={{
                              marginTop: '0.75rem',
                              background: '#ffffff',
                              border: uploadProgress >= 100 ? '1.5px solid #10b981' : '1.5px solid #24E0E1',
                              borderRadius: '10px',
                              padding: '0.85rem 1rem',
                              boxShadow: uploadProgress >= 100 ? '0 4px 14px rgba(16, 185, 129, 0.15)' : '0 4px 14px rgba(36, 224, 225, 0.2)'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: uploadProgress >= 100 ? '#059669' : '#451271' }}>
                                  {uploadProgress >= 100 ? (
                                    <CheckCircle2 size={16} color="#10b981" />
                                  ) : (
                                    <Loader2 size={16} color="#0284c7" style={{ animation: 'spin 1s linear infinite' }} />
                                  )}
                                  <span>{uploadStatus || (uploadProgress >= 100 ? 'Video ready & attached!' : isUploadingVideo ? 'Uploading video in background...' : 'Preparing video...')}</span>
                                </span>
                                <span style={{ fontSize: '0.88rem', fontWeight: 800, color: uploadProgress >= 100 ? '#10b981' : '#0284c7' }}>
                                  {uploadProgress}%
                                </span>
                              </div>
                              <div style={{
                                width: '100%',
                                height: '8px',
                                background: '#e2e8f0',
                                borderRadius: '999px',
                                overflow: 'hidden'
                              }}>
                                <div style={{
                                  height: '100%',
                                  width: `${uploadProgress}%`,
                                  background: uploadProgress >= 100
                                    ? 'linear-gradient(90deg, #10b981, #059669)'
                                    : 'linear-gradient(90deg, #24E0E1, #451271)',
                                  borderRadius: '999px',
                                  transition: 'width 0.3s ease-out'
                                }} />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {(videoError || (touched.video && errors.video)) && (
                        <span id="contact-video-error" className="form-error" style={{ marginTop: '0.35rem', display: 'block' }}>
                          {videoError || errors.video}
                        </span>
                      )}
                    </div>

                    {errors.submit && (
                      <div role="alert" className="form-error" style={{ display: 'block', padding: '0.75rem 1rem', borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca' }}>
                        {errors.submit}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="btn btn-purple btn-lg"
                      disabled={!isFormValid || loading}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem',
                        opacity: (!isFormValid && !loading) ? 0.65 : 1,
                        cursor: (!isFormValid && !loading) ? 'not-allowed' : 'pointer',
                        transition: 'all 0.3s ease',
                      }}
                    >
                      {loading ? (
                        <>
                          <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                          <span>{videoFile && !uploadedVideoUrl ? `Uploading Video (${uploadProgress}%)...` : 'Sending Message...'}</span>
                        </>
                      ) : (
                        <>
                          <Send size={16} />
                          <span>Send Message</span>
                        </>
                      )}
                    </button>

                    {!isFormValid && !loading && (
                      <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: '#9333ea', textAlign: 'center', fontWeight: 500 }}>
                        * Please fill in the required fields (Name, Phone, Email, Message and Feedback Video) to send your message.
                      </p>
                    )}
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ContactPage;
