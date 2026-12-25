import { createStore, compact } from '../store';

export interface FeedbackItem {
  id: number;
  _id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  rating: number;
  status: 'read' | 'unread';
  createdAt: string;
  hasVideo: boolean;
  videoUrl?: string | null;
  videoName?: string | null;
  videoSize?: string | null;
  isPublishedToTestimonials: boolean;
}

const formatFeedback = (f: any): FeedbackItem => ({
  ...f,
  _id: String(f.id),
  rating: Math.min(Math.max(Number(f.rating) || 5, 1), 5),
  status: f.status === 'read' ? 'read' : 'unread',
  hasVideo: !!f.videoUrl,
  isPublishedToTestimonials: !!f.isPublishedToTestimonials,
});

export const feedbackStore = createStore<FeedbackItem>({
  model: 'feedback',
  file: 'feedbacks.json',
  seed: [],
  orderBy: { createdAt: 'desc' },
  sort: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  format: formatFeedback,
  toDb: (f) =>
    compact({
      name: f.name,
      phone: f.phone,
      email: f.email,
      subject: f.subject,
      message: f.message,
      rating: f.rating,
      status: f.status,
      hasVideo: f.hasVideo,
      videoUrl: f.videoUrl,
      videoName: f.videoName,
      videoSize: f.videoSize,
      isPublishedToTestimonials: f.isPublishedToTestimonials,
    }),
});
