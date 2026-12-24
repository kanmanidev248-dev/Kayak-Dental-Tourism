import { createStore, compact } from '../store';
import { cleanStr } from '../security';


const INITIAL_TESTIMONIALS = [
  {
    id: 1,
    _id: '1',
    patientName: 'Prashansa Meyn (Odense, Denmark)',
    review: "I visited Kayal Dental Clinic where Dr. Sahana treated me for multiple root canals, crown placements, and a tooth extraction which was absolutely painless. Before the treatment, I had serious difficulty chewing solid foods, and now I can comfortably eat any food! The entire team at Kayal Dental was extremely empathetic, welcoming, and even adjusted appointment timings to fit my vacation schedule. A heartfelt thank you to Dr. Sahana and the whole team!",
    rating: 5,
    image: '',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    _id: '2',
    patientName: 'Rajesh Venkat',
    review: 'Got my dental implants done here. Absolutely pain-free procedure with state-of-the-art facilities. The doctors explain every step clearly. Very happy with the outcome.',
    rating: 5,
    image: '',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 3,
    _id: '3',
    patientName: 'Tony',
    review: "I work in Denmark and came to Kayal Dental Clinic for dental checkups and treatments after my wife had an amazing experience with Dr. Sahana. Dr. Sahana, Dr. Usha, and Dr. Bhaskar performed my root canal procedures in a very gentle and completely painless manner. We are all extremely happy with the results. I highly recommend Kayal Dental Clinic for international patients from anywhere in the world!",
    rating: 5,
    image: '',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 4,
    _id: '4',
    patientName: 'Suresh Babu',
    review: 'Excellent orthodontic treatment with clear aligners. My teeth are perfectly aligned now in just 14 months. Transparent pricing and no hidden costs.',
    rating: 5,
    image: '',
    status: 'active',
    createdAt: new Date().toISOString(),
  }
];


const formatTestimonial = (t: any) => ({
  ...t,
  _id: String(t.id),
  rating: Math.min(Math.max(Number(t.rating) || 5, 1), 5),
  status: t.status === 'inactive' ? 'inactive' : 'active',
});

export const testimonialStore = createStore({
  model: 'testimonial',
  file: 'testimonials.json',
  seed: INITIAL_TESTIMONIALS,
  orderBy: { createdAt: 'desc' },
  sort: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  format: formatTestimonial,
  toDb: (t) => compact({ patientName: t.patientName, review: t.review, rating: t.rating, image: t.image, status: t.status }),
});

export const readBody = (body: any, partial: boolean) => {
  const data: Record<string, any> = {};
  const errors: string[] = [];
  const has = (k: string) => body[k] !== undefined;
  if (!partial || has('patientName')) {
    data.patientName = cleanStr(body.patientName, 100);
    if (data.patientName.length < 2) errors.push('Patient name is required.');
  }
  if (!partial || has('review')) {
    data.review = cleanStr(body.review, 3000);
    if (data.review.length < 5) errors.push('Review text is required.');
  }
  if (!partial || has('rating')) {
    const r = parseInt(body.rating ?? '5', 10);
    data.rating = r >= 1 && r <= 5 ? r : 5;
  }
  if (!partial || has('status')) data.status = body.status === 'inactive' ? 'inactive' : 'active';
  if (has('image') && typeof body.image === 'string') data.image = cleanStr(body.image, 2048);
  return { data, errors };
};
