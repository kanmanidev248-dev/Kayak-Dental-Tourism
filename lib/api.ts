import axios from 'axios';

// The API lives in this same Next.js app (app/api), so every call is a same-origin request to /api.
const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('kayal_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 errors (token expired)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('kayal_admin_token');
      localStorage.removeItem('kayal_admin_user');
      if (window.location.pathname.startsWith('/admin') && window.location.pathname !== '/admin/login') {
        window.location.href = '/admin/login';
      }
    }
    return Promise.reject(error);
  }
);

// ── Auth ──────────────────────────────────────────────
export const authAPI = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  getMe: () => api.get('/auth/me'),
};

// ── Doctors ───────────────────────────────────────────
export const doctorsAPI = {
  getAll: () => api.get('/doctors'),
  getAllAdmin: () => api.get('/doctors/admin/all'),
  getById: (id: string) => api.get(`/doctors/${id}`),
  create: (data: FormData) =>
    api.post('/doctors', data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id: string, data: FormData) =>
    api.put(`/doctors/${id}`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  delete: (id: string) => api.delete(`/doctors/${id}`),
};

// ── Services ──────────────────────────────────────────
export const servicesAPI = {
  getAll: () => api.get('/services'),
  getAllAdmin: () => api.get('/services/admin/all'),
  getBySlug: (slug: string) => api.get(`/services/slug/${slug}`),
  create: (data: FormData) =>
    api.post('/services', data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id: string, data: FormData) =>
    api.put(`/services/${id}`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  delete: (id: string) => api.delete(`/services/${id}`),
};

// ── Appointments ──────────────────────────────────────
export const appointmentsAPI = {
  getAll: (params?: Record<string, string | number>) => api.get('/appointments', { params }),
  getStats: () => api.get('/appointments/stats'),
  getBookedSlots: (date: string, doctorName?: string) =>
    api.get('/appointments/booked-slots', { params: { date, ...(doctorName ? { doctorName } : {}) } }),
  uploadAttachments: (formData: FormData, onProgress?: (percent: number) => void) =>
    api.post('/appointments/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          if (onProgress) onProgress(percent);
        }
      },
    }),
  create: (data: Record<string, unknown>) => api.post('/appointments', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/appointments/${id}`, data),
  delete: (id: string) => api.delete(`/appointments/${id}`),
  /** Turn an online consultation into a confirmed clinic appointment. */
  bookVisit: (id: string, data: { appointmentDate: string; appointmentTime: string; serviceName?: string; adminNote?: string }) =>
    api.post(`/appointments/${id}/book-visit`, data),
  /** Send the patient's email again: the current status email, or the booking confirmation. */
  resendEmail: (id: string, kind: 'status' | 'confirmation' = 'status') => api.post(`/appointments/${id}/email`, { kind }),
};

// ── Website email (admin) ─────────────────────────────
export const emailAPI = {
  /** Settings summary, mail-server login check and recent send results. `check` forces a fresh login check. */
  status: (check = false) => api.get('/email', { params: check ? { check: 1 } : {} }),
  sendTest: () => api.post('/email/test'),
};

// ── Testimonials ──────────────────────────────────────
export const testimonialsAPI = {
  getAll: () => api.get('/testimonials'),
  getAllAdmin: () => api.get('/testimonials/admin/all'),
  create: (data: FormData) =>
    api.post('/testimonials', data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id: string, data: FormData) =>
    api.put(`/testimonials/${id}`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  delete: (id: string) => api.delete(`/testimonials/${id}`),
};

// ── FAQs ──────────────────────────────────────────────
export const faqsAPI = {
  getAll: () => api.get('/faqs'),
  getAllAdmin: () => api.get('/faqs/admin/all'),
  create: (data: Record<string, unknown>) => api.post('/faqs', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/faqs/${id}`, data),
  delete: (id: string) => api.delete(`/faqs/${id}`),
};

// ── Feedback ──────────────────────────────────────────
export const feedbackAPI = {
  getAll: () => api.get('/feedback'),
  /** Public: published reviews only, no patient contact details. */
  getPublished: () => api.get('/feedback/published'),
  create: (data: Record<string, unknown>) => api.post('/feedback', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/feedback/${id}`, data),
  delete: (id: string) => api.delete(`/feedback/${id}`),
};

export default api;
