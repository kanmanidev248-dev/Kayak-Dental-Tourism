import { createStore, compact } from '../store';
import { cleanStr } from '../security';


const INITIAL_FAQS = [
  {
    id: 1,
    _id: '1',
    question: 'How often should I visit the dentist?',
    answer: 'We recommend a dental check-up every 6 months to maintain healthy teeth and gums. Regular visits help detect problems early and prevent costly treatments.',
    displayOrder: 1,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    _id: '2',
    question: 'Do dental treatments cause pain?',
    answer: 'Most treatments are performed using modern techniques and appropriate anesthesia to ensure patient comfort. At KAYAL, we prioritize pain-free dentistry in a calm, reassuring environment.',
    displayOrder: 2,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 3,
    _id: '3',
    question: 'Do you offer braces and clear aligners?',
    answer: 'Yes. We provide comprehensive orthodontic solutions including traditional metal braces, ceramic braces, and clear aligners based on individual patient requirements and lifestyle preferences.',
    displayOrder: 3,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 4,
    _id: '4',
    question: 'How long does a dental implant procedure take?',
    answer: 'The full dental implant process typically takes 3–6 months. This includes the implant placement, healing period (osseointegration), and crown fitting. The dentist will provide a personalized timeline after examination.',
    displayOrder: 4,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 5,
    _id: '5',
    question: 'Is teeth whitening safe?',
    answer: 'Professional teeth whitening performed under dental supervision is safe and effective for most patients. Our dental team assesses your suitability before treatment and uses only medical-grade whitening products.',
    displayOrder: 5,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 6,
    _id: '6',
    question: 'Do you provide emergency dental care?',
    answer: 'Yes. We provide emergency dental care for urgent dental problems such as severe toothache, broken teeth, or dental trauma. Contact our clinic immediately and we will prioritize your appointment.',
    displayOrder: 6,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 7,
    _id: '7',
    question: 'What age should my child first visit the dentist?',
    answer: 'We recommend bringing your child for their first dental visit when their first tooth appears, or by their first birthday. Early visits help establish healthy habits and prevent future problems.',
    displayOrder: 7,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 8,
    _id: '8',
    question: 'How do I take care of dental implants?',
    answer: 'Dental implants require the same care as natural teeth — brushing twice daily, flossing, and regular dental check-ups. With proper care, implants can last a lifetime.',
    displayOrder: 8,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
];


const formatFAQ = (f: any) => ({
  ...f,
  _id: String(f.id),
  displayOrder: Number(f.displayOrder) || 0,
  status: f.status === 'inactive' ? 'inactive' : 'active',
});

export const faqStore = createStore({
  model: 'fAQ',
  file: 'faqs.json',
  seed: INITIAL_FAQS,
  orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
  sort: (a, b) =>
    (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0) || (Number(a.id) || 0) - (Number(b.id) || 0),
  format: formatFAQ,
  toDb: (f) => compact({ question: f.question, answer: f.answer, status: f.status, displayOrder: f.displayOrder }),
});

export const readBody = (body: any, partial: boolean) => {
  const data: Record<string, any> = {};
  const errors: string[] = [];
  const has = (k: string) => body[k] !== undefined;
  if (!partial || has('question')) {
    data.question = cleanStr(body.question, 500);
    if (data.question.length < 5) errors.push('Question is required.');
  }
  if (!partial || has('answer')) {
    data.answer = cleanStr(body.answer, 5000);
    if (data.answer.length < 2) errors.push('Answer is required.');
  }
  if (!partial || has('displayOrder')) {
    const n = parseInt(body.displayOrder ?? '0', 10);
    data.displayOrder = isNaN(n) ? 0 : Math.min(Math.max(n, 0), 9999);
  }
  if (!partial || has('status')) data.status = body.status === 'inactive' ? 'inactive' : 'active';
  return { data, errors };
};
