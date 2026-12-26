export interface TwinPersona {
  id: 'executive' | 'founder' | 'heritage' | 'nysc';
  label: string;
  role: string;
  imageUrl: string;
  fullBodyUrl: string;
  accentHex: string;
  backdropSample: 'transparent-circle' | 'studio-brown';
  cropTop?: number;
  cropBottom?: number;
}

export const DAVID_PORTRAITS = {
  headshotSuit: '/assets/aistudio/myimage_b615fe63.png',
  nyscSalute: '/assets/aistudio/David_NYSC_d33ae80a.jpg',
  datamesolutionSit: '/assets/aistudio/Datamesolution_sit_d28aee80.jpg',
  suitHalf: '/portfolio/portraits/dopics.jpg',
  suitFull: '/portfolio/portraits/dsuit.jpg',
  datamesolutionHalf: '/portfolio/portraits/datame.jpg',
  igboStanding: '/portfolio/portraits/igbo-attire.jpg',
  igboSeated: '/portfolio/portraits/sitigbo.jpg',
  playful: '/portfolio/portraits/playful-david.jpg',
} as const;

export const TWIN_PERSONAS: TwinPersona[] = [
  {
    id: 'executive',
    label: 'Executive',
    role: 'Software & AI Engineer',
    imageUrl: DAVID_PORTRAITS.headshotSuit,
    fullBodyUrl: DAVID_PORTRAITS.suitFull,
    accentHex: '#3b82f6',
    backdropSample: 'transparent-circle',
  },
  {
    id: 'founder',
    label: 'Founder',
    role: 'CEO, Datamesolution',
    imageUrl: DAVID_PORTRAITS.datamesolutionHalf,
    fullBodyUrl: DAVID_PORTRAITS.datamesolutionSit,
    accentHex: '#0ea5e9',
    backdropSample: 'studio-brown',
  },
  {
    id: 'heritage',
    label: 'Heritage',
    role: 'Igbo Attire · Culture',
    imageUrl: DAVID_PORTRAITS.igboStanding,
    fullBodyUrl: DAVID_PORTRAITS.igboSeated,
    accentHex: '#d97706',
    backdropSample: 'studio-brown',
  },
  {
    id: 'nysc',
    label: 'Service',
    role: 'NYSC · Educator',
    imageUrl: DAVID_PORTRAITS.nyscSalute,
    fullBodyUrl: DAVID_PORTRAITS.nyscSalute,
    accentHex: '#10b981',
    backdropSample: 'studio-brown',
  },
];

export const PORTFOLIO_LINKS = {
  portfolioRepo: 'https://github.com/Docziet/david-okereke-portfolio',
  github: 'https://github.com/Docziet',
  linkedin: 'https://www.linkedin.com/in/davidokereke/',
  facebook: 'https://www.facebook.com/D.okedav/',
  legacyPortfolio: 'https://docziet.github.io/Personalsite',
  datamesolution: 'https://datamesolution.com/',
  datamesolutionNew: 'https://datamesolution.ng/',
  jambyte: 'https://jambyte.vercel.app/',
  datamefinance: 'https://datamefinance.ai.studio/',
  bizmio: 'https://bizmio.ai.studio/',
  dwellingly: 'https://dwellingly.ai.studio/',
} as const;

export const VERIFIED_METRICS = [
  {
    value: '13,840',
    label: 'Platform Users (Dec 2026)',
    context: 'Datamesolution · 5k (2023) → 10k (2025) → 13,840',
  },
  {
    value: '1,000+',
    label: 'Play Store Downloads',
    context: 'Datamesolution Android app (tracked separately)',
  },
  {
    value: '700+',
    label: 'Learners Trained',
    context: 'Brainbench (2024–2025) · 100+ devs at Kinplus',
  },
  {
    value: '4.32 / 5.00',
    label: 'B.Tech CGPA (2:1)',
    context: 'FUTA Computer Science · M.Tech IT Researcher',
  },
] as const;

export const PROJECT_GALLERIES: Record<string, Array<{ url: string; caption: string }>> = {
  jambyte: [
    { url: '/portfolio/screenshots/jambyte_97051305.png', caption: 'Jambyte overview' },
    { url: '/portfolio/screenshots/jambyte__2__a5c73752.png', caption: 'Study workspace' },
    { url: '/portfolio/screenshots/jambyte__3__8cf4012f.png', caption: 'Adaptive practice loop' },
    { url: '/portfolio/screenshots/jambyte_practice_2cef353f.PNG', caption: 'UTME practice session' },
    { url: '/portfolio/screenshots/jambyte__5__8d470224.png', caption: 'Performance analytics' },
    { url: '/portfolio/screenshots/Jambyte__6__0d109d5c.png', caption: 'Mastery tracking' },
    { url: '/portfolio/screenshots/jambyte_leaderboard_a5871020.PNG', caption: 'Leaderboard view' },
  ],
  'datamesolution-finance': [
    { url: '/portfolio/screenshots/datamefinance__2__c73ace88.png', caption: 'Financial dashboard' },
    { url: '/portfolio/screenshots/datamefinance__3__8cabd237.png', caption: 'Owed & receivables view' },
    { url: '/portfolio/screenshots/datamefinance__4__8f53a2e0.png', caption: 'Business finance overview' },
    { url: '/portfolio/screenshots/datamefinance_59c9a7de.png', caption: 'Launch screen' },
  ],
  bizmio: [
    { url: '/portfolio/screenshots/bizmio_496e8e57.PNG', caption: 'BizMIO editorial hero' },
    { url: '/portfolio/screenshots/Bizmio2_d91f89c2.PNG', caption: 'Operations home' },
    { url: '/portfolio/screenshots/bizmio3_fe18d5a5.PNG', caption: 'Expense tracking' },
    { url: '/portfolio/screenshots/bizmio4_fb37fb2e.PNG', caption: 'WhatsApp workflow integration' },
  ],
  dwellingly: [
    { url: '/portfolio/screenshots/Koranest1_d7bda0cb.PNG', caption: 'Dwellingly landing view' },
    { url: '/portfolio/screenshots/koranest4_0167e3c9.PNG', caption: 'Landlord dashboard' },
    { url: '/portfolio/screenshots/koranest3_5c3763c8.PNG', caption: 'Property onboarding' },
    { url: '/portfolio/screenshots/Koranest2_13aff9df.PNG', caption: 'Mobile landlord view' },
  ],
};

export const PORTFOLIO_CVS = [
  {
    label: 'AI Engineering CV',
    filename: 'Okereke_David_Chidozie_AI_CV.pdf',
    url: '/portfolio/cv/Okereke_David_Chidozie_AI_CV_f8beeeb7.pdf',
    note: 'AI systems & M.Tech focus',
  },
  {
    label: 'Technical CV',
    filename: 'Okereke_David_Chidozie_CV_Technical.pdf',
    url: '/portfolio/cv/Okereke_David_Chidozie_CV_Technical_30b673f0.pdf',
    note: 'Software, UI/UX & engineering',
  },
  {
    label: 'IT & Operations CV',
    filename: 'Okereke_David_Chidozie_CV_IT.pdf',
    url: '/portfolio/cv/Okereke_David_Chidozie___CV_IT_8ab69d66.pdf',
    note: 'CBT, networks & teaching',
  },
  {
    label: 'MTN Short CV',
    filename: 'Okereke_David_Chidozie_MTN_Short_CV.pdf',
    url: '/portfolio/cv/Okereke_David_Chidozie_MTN_Short_CV_e95e8bce.pdf',
    note: 'Concise executive profile',
  },
] as const;

export const PORTFOLIO_TESTIMONIALS = [
  {
    name: 'Olosunde Vincent',
    role: 'Design Collaborator & Partner',
    organization: 'Creative Partner',
    avatar: '/portfolio/avatars/timi.jpg',
    quote:
      "David's structured content and clarity made my design workflow noticeably smoother, boosting both productivity and consistency across deliverables.",
  },
  {
    name: 'Micheal',
    role: 'Digital Literacy Trainee',
    organization: 'Training Cohort',
    avatar: '/portfolio/avatars/micheal.jpg',
    quote:
      "David's patient, hands-on teaching style broke down digital tools in a way that left me genuinely confident applying them on my own.",
  },
  {
    name: 'Marvellous A.',
    role: 'Campus Stakeholder',
    organization: 'Institutional User',
    avatar: '/portfolio/avatars/marvellous.jpeg',
    quote:
      'Datamesolution gave students reliable access to affordable data and utility services when standard channels were costly and fragmented.',
  },
] as const;

export const GALLERY_PORTRAITS = [
  { url: DAVID_PORTRAITS.suitHalf, title: 'Executive Studio', role: 'Software & AI Engineer' },
  { url: DAVID_PORTRAITS.suitFull, title: 'Full Suit Portrait', role: 'Speaker & Product Lead' },
  { url: DAVID_PORTRAITS.datamesolutionHalf, title: 'Founder Portrait', role: 'CEO, Datamesolution' },
  { url: DAVID_PORTRAITS.nyscSalute, title: 'NYSC Service', role: 'Brainbench Trainer (2024–2025)' },
  { url: DAVID_PORTRAITS.igboStanding, title: 'Igbo Heritage', role: 'Cultural Identity' },
  { url: DAVID_PORTRAITS.playful, title: 'Educator & Mentor', role: 'Approachable & Collaborative' },
] as const;

export const KEY_CREDENTIALS = [
  { title: 'M.Tech, Information Technology', detail: 'FUTA · 2025/2026 – Present (Thesis Stage)' },
  { title: 'B.Tech, Computer Science (4.32/5.00)', detail: 'FUTA · 2019–2024 · 2:1 & 4× Dean’s List' },
  { title: 'MTN Foundation ICT Scholar', detail: '2020–2024 · National Merit Scholarship' },
  { title: 'Federal Government Scholarship', detail: '2022–2023 · FSB Academic Award' },
  { title: 'Frontend & 3MTT Instructor', detail: 'Kinplus Technologies · 100+ devs mentored' },
  { title: 'AI Engineering & UX Certified', detail: 'Axia Africa · Udacity · ALX/AWS · Cisco · Meta×MTN' },
] as const;
