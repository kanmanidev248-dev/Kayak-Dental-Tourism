import { createStore, compact, toArray } from '../store';
import { cleanStr } from '../security';


const INITIAL_SERVICES = [
  {
    id: 1,
    _id: '1',
    name: 'Teeth Alignment',
    slug: 'teeth-alignment',
    shortDescription: 'Correct misaligned teeth with braces or modern orthodontic solutions.',
    description: "Teeth alignment treatments help correct misaligned, crowded, or spaced teeth to improve both dental health and aesthetics. We offer traditional metal braces, ceramic braces, and invisible aligners tailored to each patient's needs.",
    benefits: ['Improved bite function', 'Enhanced smile aesthetics', 'Better oral hygiene', 'Boosted self-confidence', 'Reduced risk of dental decay'],
    treatmentProcess: 'Consultation → X-ray & Dental Scan → Custom Treatment Plan → Brace/Aligner Fitting → Regular Adjustments → Retainer Phase',
    whoNeeds: 'Suitable for patients with crowded, spaced, or misaligned teeth of all ages.',
    duration: '12–24 months depending on severity',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    _id: '2',
    name: 'Teeth Replacement',
    slug: 'teeth-replacement',
    shortDescription: 'Restore missing teeth with comfortable and natural-looking solutions.',
    description: 'We provide comprehensive teeth replacement options including dental implants, bridges, and dentures. Our specialists recommend the best solution based on your dental health, bone structure, and lifestyle.',
    benefits: ['Restore chewing ability', 'Prevent bone loss', 'Improve speech', 'Natural appearance', 'Long-lasting results'],
    treatmentProcess: 'Assessment → Treatment Selection → Preparation → Placement → Healing & Adjustment',
    whoNeeds: 'Patients with one or more missing teeth due to injury, decay, or gum disease.',
    duration: 'Varies: Implants 3–6 months, Bridges 2–3 weeks',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 3,
    _id: '3',
    name: 'Smile Designing',
    slug: 'smile-designing',
    shortDescription: 'Enhance your smile with personalized cosmetic dental treatments.',
    description: 'Smile designing is a comprehensive cosmetic dental process that combines multiple treatments like veneers, teeth whitening, bonding, and reshaping to create your perfect smile tailored to your facial features.',
    benefits: ['Complete smile transformation', 'Boosts confidence', 'Personalized results', 'Minimal invasive options', 'Long-lasting aesthetic improvement'],
    treatmentProcess: 'Smile Analysis → Digital Preview → Treatment Planning → Execution → Final Reveal',
    whoNeeds: 'Anyone unhappy with the color, shape, size, or alignment of their teeth.',
    duration: '2–8 weeks depending on treatments involved',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 4,
    _id: '4',
    name: 'Dental Implants',
    slug: 'dental-implants',
    shortDescription: 'Restore missing teeth with permanent titanium implants.',
    description: 'Dental implants are titanium posts surgically placed into the jawbone to act as artificial tooth roots. They provide a strong foundation for fixed or removable replacement teeth that match your natural teeth.',
    benefits: ['Permanent solution', 'Looks and feels natural', 'Preserves jawbone', 'No impact on adjacent teeth', 'Easy maintenance'],
    treatmentProcess: 'Consultation → X-ray & Scan → Implant Placement → Healing Period (osseointegration) → Crown Placement',
    whoNeeds: 'Adults with one or more missing teeth who have sufficient jawbone density.',
    duration: '3–6 months total treatment',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 5,
    _id: '5',
    name: 'Root Canal Treatment',
    slug: 'root-canal-treatment',
    shortDescription: 'Save infected teeth with painless root canal therapy.',
    description: 'Root canal treatment removes infected or damaged pulp from inside the tooth, cleans and disinfects the root canals, and seals the tooth to prevent future infection. Modern techniques make the procedure virtually painless.',
    benefits: ['Saves natural tooth', 'Eliminates severe toothache', 'Prevents infection spread', 'Cost-effective vs extraction', 'Quick recovery'],
    treatmentProcess: 'Diagnosis → Local Anesthesia → Pulp Removal → Canal Cleaning → Filling & Sealing → Crown Placement',
    whoNeeds: 'Patients with severe tooth pain, deep decay, cracked teeth, or infected pulp.',
    duration: '1–3 appointments over 1–2 weeks',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 6,
    _id: '6',
    name: 'Teeth Whitening',
    slug: 'teeth-whitening',
    shortDescription: 'Brighten your smile with professional whitening treatments.',
    description: 'Professional teeth whitening uses medical-grade bleaching agents to remove stains and discoloration, making your teeth several shades whiter. We offer in-office and take-home whitening options.',
    benefits: ['Noticeably whiter teeth', 'Safe & supervised', 'Quick results', 'Boosts confidence', 'Long-lasting with care'],
    treatmentProcess: 'Shade Assessment → Gum Protection → Whitening Gel Application → Light Activation → Results Evaluation',
    whoNeeds: 'Anyone with stained or discolored teeth due to coffee, tea, tobacco, or aging.',
    duration: '1 hour in-office or 2 weeks take-home',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 7,
    _id: '7',
    name: 'Braces',
    slug: 'braces',
    shortDescription: 'Traditional and ceramic braces for effective teeth straightening.',
    description: 'Braces are orthodontic devices that correct misaligned teeth and bite issues. We offer metal braces and aesthetic ceramic braces that blend with your tooth color for a discreet appearance.',
    benefits: ['Proven effective', 'Works for complex cases', 'Durable', 'Customizable', 'Cost-effective orthodontic option'],
    treatmentProcess: 'Orthodontic Assessment → Brace Selection → Fitting → Monthly Adjustments → Removal & Retainer',
    whoNeeds: 'Children, teens, and adults with crowded, gapped, or misaligned teeth.',
    duration: '12–24 months',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 8,
    _id: '8',
    name: 'Pediatric Dentistry',
    slug: 'pediatric-dentistry',
    shortDescription: 'Gentle, fun dental care specially designed for children.',
    description: 'Our pediatric dental services focus on preventive care and early intervention for children from 1 year of age. We create a positive, fun dental experience to help children build healthy oral habits for life.',
    benefits: ['Child-friendly environment', 'Pain-free approach', 'Preventive focus', 'Builds positive dental habits', 'Early problem detection'],
    treatmentProcess: 'Friendly Introduction → Gentle Examination → Preventive Cleaning/Treatment → Education & Tips → Reward & Praise',
    whoNeeds: 'Children and teens from age 1 to 18 years.',
    duration: '30–45 minutes per visit',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 9,
    _id: '9',
    name: 'Emergency Dental Care',
    slug: 'emergency-dental-care',
    shortDescription: 'Prompt care for dental emergencies including toothache, trauma, and broken teeth.',
    description: 'Immediate compassionate dental care for severe toothaches, chipped or knocked-out teeth, broken restorations, and dental trauma.',
    benefits: ['Same-day consultation', 'Rapid pain relief', 'Emergency extractions', 'Fractured tooth repair', 'Infection management'],
    treatmentProcess: 'Immediate Triage → Digital X-Ray → Pain Relief Anesthesia → Emergency Intervention → Aftercare Plan',
    whoNeeds: 'Anyone experiencing sudden unbearable toothache, oral trauma, broken teeth, or dental emergencies.',
    duration: 'Immediate same-day care (45–60 mins)',
    status: 'active',
    createdAt: new Date().toISOString(),
  }
];

const slugify = (name: string): string =>
  name.toLowerCase().trim().replace(/&/g, 'and').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');

const formatService = (s: any) => ({
  ...s,
  _id: String(s.id),
  benefits: toArray(s.benefits),
  status: s.status === 'inactive' ? 'inactive' : 'active',
});

export const serviceStore = createStore({
  model: 'service',
  file: 'services.json',
  seed: INITIAL_SERVICES,
  orderBy: { createdAt: 'asc' },
  sort: (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0),
  format: formatService,
  toDb: (s) =>
    compact({
      name: s.name,
      slug: s.slug,
      image: s.image,
      shortDescription: s.shortDescription,
      description: s.description,
      benefits: s.benefits !== undefined ? JSON.stringify(toArray(s.benefits)) : undefined,
      treatmentProcess: s.treatmentProcess,
      whoNeeds: s.whoNeeds,
      duration: s.duration,
      status: s.status,
    }),
});

export const readServiceBody = (body: any, partial: boolean) => {
  const data: Record<string, any> = {};
  const errors: string[] = [];
  const has = (k: string) => body[k] !== undefined;

  if (!partial || has('name')) {
    data.name = cleanStr(body.name, 120);
    if (data.name.length < 2) errors.push('Service name is required.');
  }
  if (has('slug') && String(body.slug).trim()) data.slug = slugify(String(body.slug));
  else if (data.name) data.slug = slugify(data.name);
  if (!partial || has('shortDescription')) data.shortDescription = cleanStr(body.shortDescription, 500);
  if (!partial || has('description')) data.description = cleanStr(body.description, 5000);
  if (!partial || has('duration')) data.duration = cleanStr(body.duration, 100);
  if (!partial || has('benefits')) data.benefits = toArray(body.benefits).map((b) => cleanStr(b, 300)).filter(Boolean);
  if (!partial || has('treatmentProcess')) data.treatmentProcess = cleanStr(body.treatmentProcess, 5000) || null;
  if (!partial || has('whoNeeds')) data.whoNeeds = cleanStr(body.whoNeeds, 3000) || null;
  if (!partial || has('status')) data.status = body.status === 'inactive' ? 'inactive' : 'active';
  if (has('image') && typeof body.image === 'string') data.image = cleanStr(body.image, 2048);
  if (data.slug !== undefined && !data.slug) errors.push('Service name must contain letters or numbers.');
  return { data, errors };
};

export const slugTaken = async (slug: string, exceptId?: string) => {
  const found = await serviceStore.list({ slug });
  return found.some((s: any) => String(s.id) !== String(exceptId));
};
