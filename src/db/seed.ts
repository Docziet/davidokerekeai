import { eq, and } from 'drizzle-orm';
import { db } from './index.ts';
import {
  actionRequests,
  integrations,
  knowledgeEntries,
  memories,
  permissions,
  profiles,
  projects,
  tasks,
  userPreferences,
} from './schema.ts';
import { getOwnerEmail } from '../middleware/auth.ts';
import { PROJECT_IMAGES } from '../shared/constants.ts';
import { PORTFOLIO_LINKS } from '../shared/portfolioAssets.ts';

let seedPromise: Promise<void> | null = null;
const PORTFOLIO_SYNC_MARKER = 'portfolio-github-import-v2-2026-12-25';

/**
 * Idempotent database seed + portfolio sync routine populating David Okereke Chidozie's
 * verified records imported from https://github.com/Docziet/david-okereke-portfolio.
 */
export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    console.error('Database seed error:', err);
  });
  return seedPromise;
}

async function runSeed() {
  const ownerEmail = getOwnerEmail();
  const existingOwners = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, ownerEmail))
    .limit(1);

  let owner = existingOwners[0];
  if (!owner) {
    const [inserted] = await db
      .insert(profiles)
      .values({
        uid: `seed-owner-${ownerEmail}`,
        email: ownerEmail,
        fullName: 'David Okereke Chidozie',
        displayName: 'David Okereke',
        role: 'owner',
        headline:
          'Technology Entrepreneur, Frontend & 3MTT Instructor, M.Tech IT Researcher & Emerging AI Engineer',
        bio: 'Nigerian technology entrepreneur, software developer, and technology educator. Founder & CEO of Datamesolution Technologies (est. August 2021, 13,840 users as of Dec 2026). B.Tech Computer Science graduate of FUTA (4.32/5.00, 2:1) and M.Tech Information Technology researcher building grounded AI applications and digital products.',
        location: 'Ado-Ekiti, Ekiti State, Nigeria',
        education:
          'M.Tech Information Technology (FUTA, 2025/2026–Present) · B.Tech Computer Science, FUTA (4.32/5.00, 2:1)',
        avatarUrl: PROJECT_IMAGES.davidPortrait,
        portfolioUrl: PORTFOLIO_LINKS.portfolioRepo,
        githubUrl: PORTFOLIO_LINKS.github,
        linkedinUrl: PORTFOLIO_LINKS.linkedin,
      })
      .returning();
    owner = inserted;
  } else {
    // Keep profile links, real headshot, and verified M.Tech + metrics synced idempotently
    await db
      .update(profiles)
      .set({
        headline:
          'Technology Entrepreneur, Frontend & 3MTT Instructor, M.Tech IT Researcher & Emerging AI Engineer',
        bio: 'Nigerian technology entrepreneur, software developer, and technology educator. Founder & CEO of Datamesolution Technologies (est. August 2021, 13,840 users as of Dec 2026). B.Tech Computer Science graduate of FUTA (4.32/5.00, 2:1) and M.Tech Information Technology researcher building grounded AI applications and digital products.',
        location: 'Ado-Ekiti, Ekiti State, Nigeria',
        education:
          'M.Tech Information Technology (FUTA, 2025/2026–Present) · B.Tech Computer Science, FUTA (4.32/5.00, 2:1)',
        avatarUrl: PROJECT_IMAGES.davidPortrait,
        portfolioUrl: owner.portfolioUrl || PORTFOLIO_LINKS.portfolioRepo,
        githubUrl: owner.githubUrl || PORTFOLIO_LINKS.github,
        linkedinUrl: owner.linkedinUrl || PORTFOLIO_LINKS.linkedin,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, owner.id));
  }

  // User Preferences
  const existingPrefs = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.ownerId, owner.id))
    .limit(1);

  if (!existingPrefs[0]) {
    await db.insert(userPreferences).values({
      ownerId: owner.id,
      theme: 'dark',
      defaultModel: 'gemini-helium',
      thinkingLevel: 'low',
      communicationTone: 'balanced',
      requireApprovalForWrites: true,
    });
  }

  // Upsert all verified public & in-development projects from Docziet/david-okereke-portfolio
  const verifiedProjects = [
    {
      ownerId: owner.id,
      slug: 'jambyte',
      name: 'Jambyte',
      tagline: 'Live JAMB UTME preparation & AI-assisted learning platform.',
      description:
        'Live EdTech platform for Nigerian UTME candidates combining structured practice sessions, mastery tracking, performance analytics, adaptive learning loops, and competitive leaderboards.',
      category: 'EdTech',
      status: 'ongoing',
      visibility: 'public',
      role: 'Product Architect, UI/UX Designer & Developer',
      timeline: '2025 – Present',
      techStack: ['React', 'TypeScript', 'AI Tutoring', 'EdTech'],
      highlights: ['Live on jambyte.vercel.app', 'Practice loops, mastery analytics & leaderboards'],
      url: PORTFOLIO_LINKS.jambyte,
      imageUrl: PROJECT_IMAGES.utmeAssist,
      sortOrder: 1,
    },
    {
      ownerId: owner.id,
      slug: 'datamesolution',
      name: 'Datamesolution Technologies',
      tagline: 'Multi-service digital platform serving 13,840 users.',
      description:
        'Established in August 2021 across datamesolution.com and datamesolution.ng, delivering data subscriptions, airtime, utility payments, and digital services. Reached 5,000 users (2023) → 10,000 (2025) → 13,840 users (Dec 2026), alongside 1,000+ separate Google Play Store downloads.',
      category: 'Business Technology & FinTech',
      status: 'ongoing',
      visibility: 'public',
      role: 'Founder, CEO & Digital Product Lead',
      timeline: 'Aug 2021 – Present',
      techStack: ['Web Platform', 'Payments', 'WhatsApp Workflows', 'Android'],
      highlights: ['13,840 users (Dec 2026)', '1,000+ Play Store downloads (tracked separately)'],
      url: PORTFOLIO_LINKS.datamesolutionNew,
      imageUrl: PROJECT_IMAGES.datamesolution,
      sortOrder: 2,
    },
    {
      ownerId: owner.id,
      slug: 'datamesolution-finance',
      name: 'Datamesolution Finance',
      tagline: 'Live personal & small business financial management platform.',
      description:
        'Helps individuals and small businesses track income, expenses, receivables/owed balances, and practical business insights in one focused dashboard.',
      category: 'FinTech',
      status: 'ongoing',
      visibility: 'public',
      role: 'Product Strategist, Designer & Developer',
      timeline: '2025 – Present',
      techStack: ['React', 'TypeScript', 'AI Coaching', 'FinTech'],
      highlights: ['Live on datamefinance.ai.studio', 'Income, expense & owed balance dashboards'],
      url: PORTFOLIO_LINKS.datamefinance,
      imageUrl: PROJECT_IMAGES.datameFinance,
      sortOrder: 3,
    },
    {
      ownerId: owner.id,
      slug: 'bizmio',
      name: 'BizMIO',
      tagline: 'Editorial ledger for small business operations & WhatsApp workflows.',
      description:
        'Clean business operations ledger supporting SME record-keeping, expense tracking, and practical WhatsApp-oriented workflow integration.',
      category: 'SaaS & Business Apps',
      status: 'ongoing',
      visibility: 'public',
      role: 'Product Lead & Interface Designer',
      timeline: '2025 – Present',
      techStack: ['React', 'UI/UX', 'WhatsApp Workflows', 'SaaS'],
      highlights: ['Live on bizmio.ai.studio', 'Designed for Nigerian SME daily operations'],
      url: PORTFOLIO_LINKS.bizmio,
      imageUrl: PROJECT_IMAGES.bizmio,
      sortOrder: 4,
    },
    {
      ownerId: owner.id,
      slug: 'dwellingly',
      name: 'Dwellingly',
      tagline: 'Nigerian rental infrastructure & property management platform.',
      description:
        'Formerly KoraNest; live multi-role rental infrastructure and landlord ledger platform (under active development) featuring onboarding, dashboards, and mobile landlord views.',
      category: 'SaaS & PropTech',
      status: 'ongoing',
      visibility: 'public',
      role: 'Creator, Product Architect & Developer',
      timeline: '2026',
      techStack: ['React', 'TypeScript', 'Multi-Role Ledger', 'PropTech'],
      highlights: ['Live on dwellingly.ai.studio', 'Landlord dashboards & onboarding live; active expansion'],
      url: PORTFOLIO_LINKS.dwellingly,
      imageUrl: PROJECT_IMAGES.dwellingly,
      sortOrder: 5,
    },
    {
      ownerId: owner.id,
      slug: 'mentorgrid',
      name: 'MentorGrid',
      tagline: 'Frontend development tutorial & guided mentorship platform.',
      description:
        'Educational platform in development connecting aspiring developers with structured curriculum paths, guided frontend exercises, and accountable feedback.',
      category: 'EdTech',
      status: 'concept',
      visibility: 'public',
      role: 'Creator, Curriculum Designer & Frontend Developer',
      timeline: '2026 – In Development',
      techStack: ['Community UX', 'Frontend Curriculum', 'Learning Design'],
      highlights: ['In development — distinct from live Jambyte platform'],
      sortOrder: 6,
    },
    {
      ownerId: owner.id,
      slug: 'skillpath-ai',
      name: 'SkillPath AI',
      tagline: 'Personalized AI learning & skill mastery architecture.',
      description:
        'In-development intelligent learning architecture exploring adaptive pathways, prerequisite mapping, and practical mastery verification.',
      category: 'AI & Intelligent Apps',
      status: 'concept',
      visibility: 'public',
      role: 'Creator & System Architect',
      timeline: '2026 – In Development',
      techStack: ['AI Architecture', 'RAG', 'Adaptive Learning'],
      highlights: ['In development / concept exploration'],
      sortOrder: 7,
    },
    {
      ownerId: owner.id,
      slug: 'utme-assist',
      name: 'UTME Assist (Evolved into Jambyte)',
      tagline: 'Early concept precursor to the live Jambyte platform.',
      description:
        'Original educational platform concept for Nigerian UTME preparation that evolved into the live Jambyte product at jambyte.vercel.app.',
      category: 'EdTech',
      status: 'completed',
      visibility: 'public',
      role: 'Creator & Engineer',
      timeline: 'Evolved into Jambyte',
      techStack: ['React', 'TypeScript', 'EdTech'],
      highlights: ['Precursor to live Jambyte platform'],
      url: PORTFOLIO_LINKS.jambyte,
      imageUrl: PROJECT_IMAGES.utmeAssist,
      sortOrder: 8,
    },
  ];

  for (const proj of verifiedProjects) {
    await db
      .insert(projects)
      .values(proj)
      .onConflictDoUpdate({
        target: projects.slug,
        set: {
          name: proj.name,
          tagline: proj.tagline,
          description: proj.description,
          category: proj.category,
          status: proj.status,
          visibility: proj.visibility,
          role: proj.role,
          timeline: proj.timeline,
          techStack: proj.techStack,
          highlights: proj.highlights,
          url: proj.url ?? null,
          imageUrl: proj.imageUrl ?? null,
          sortOrder: proj.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  // Knowledge Entries — idempotent sync by (ownerId, title)
  const verifiedKnowledge = [
    {
      category: 'Personal identity and biography',
      title: 'Who David Okereke Chidozie Is',
      content:
        'Okereke David Chidozie is a Nigerian technology entrepreneur, software developer, UI/UX designer, and technology educator based in Ado-Ekiti, Ekiti State, Nigeria. He is the Founder & CEO of Datamesolution Technologies (est. August 2021), Frontend & 3MTT Software Development Instructor at Kinplus Technologies, and an M.Tech Information Technology researcher at FUTA.',
      summary: 'Core biography and verified public identity.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['biography', 'nigeria', 'founder', 'ado-ekiti'],
    },
    {
      category: 'Education and academic background',
      title: 'M.Tech Information Technology & B.Tech Computer Science — FUTA',
      content:
        'B.Tech Computer Science, Federal University of Technology, Akure (FUTA), 2019–2024: Graduated Second Class Upper Honours (2:1), CGPA 4.32/5.00, 4× Dean’s List recognition. Final year project: Mobile Alert System for Disseminating Lassa Fever Outbreak Information (Dec 2023). Currently pursuing M.Tech Information Technology at FUTA (2025/2026 – Present, coursework completed, thesis stage). Focus areas: AI, Data Systems, IoT, Software Systems. M.Tech research (June 2026): Development of a Multi-Agent System Framework for Precision Crop Management and Resource Optimization in Southwestern Nigeria (supervised by Dr. Akinbo Racheal).',
      summary: 'Full B.Tech and M.Tech academic record at FUTA.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['education', 'futa', 'mtech', 'btech', 'research'],
    },
    {
      category: 'Professional experience',
      title: 'Work, Teaching & Engineering Experience',
      content:
        'Kinplus Technologies (April 2026 – Present, Ado-Ekiti): Frontend Development Instructor & 3MTT Software Dev. Instructor (NJFP), training 100+ aspiring developers, interns, and fellows in HTML5, CSS3, JavaScript, responsive design, and UI/UX. Datamesolution Technologies (Aug 2021 – Present): Founder, CEO & Digital Product Lead across datamesolution.com and datamesolution.ng. Brainbench Technology / Academy (Aug 2024 – Dec 2025, NYSC): Digital Literacy Instructor, CBT Technician & Project Support; trained 700+ participants under a World Bank-supported initiative. Talent Nation / Learn2Earn (2026): AI Engineering Fellow (prototyped ActionAI). RightMInd Africa (Jun–Dec 2025): Volunteer Lead Graphics Designer (+200% engagement growth per CV). Christ School Ado-Ekiti (Oct–Dec 2024): Volunteer ICT Instructor. TOLTEM LIMITED (Sep 2022 – Feb 2023): Software Dev Intern (SIWES). Davimart Provisions (2015–2025): Store Manager & Operations Support in Ekiti State.',
      summary: 'Chronological verified roles across engineering, product, and education.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['experience', 'kinplus', 'brainbench', '3mtt', 'nysc'],
    },
    {
      category: 'Entrepreneurship and business activities',
      title: 'Datamesolution Technologies — Verified Growth Metrics',
      content:
        'Founded August 2021, Datamesolution Technologies operates datamesolution.com and datamesolution.ng offering affordable data subscriptions, airtime, utility payments, and digital services. Verified growth: 5,000 users (2023) → 10,000 users (2025) → 13,840 users (December 2026), tracked separately from 1,000+ Google Play Store downloads. Also manages product evolution focusing on transaction reliability, failure handling, and WhatsApp bot workflows.',
      summary: 'Founded August 2021; 13,840 users & 1,000+ Play Store downloads.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['entrepreneurship', 'datamesolution', 'metrics', 'fintech'],
    },
    {
      category: 'Technical skills and competencies',
      title: 'Verified Technical Skills & Languages',
      content:
        'Frontend & Product Engineering: HTML5, CSS3, JavaScript, TypeScript, React, Tailwind CSS, responsive & accessible UI. Design & Product: UI/UX design, Figma prototyping, wireframing, user research, visual branding (Photoshop, Canva). AI & Data: Google AI Studio & Gemini API, prompt engineering, structured outputs, RAG, data analytics/ML foundations, exploring Groq & OpenRouter. Operations: Digital product management, payment/ledger failure handling, Excel, CBT systems & networking. Spoken Languages: English (Fluent), Igbo (Native), Yoruba (Intermediate), French (Beginner).',
      summary: 'Software, UI/UX, AI systems, operations, and languages.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['skills', 'react', 'typescript', 'ai', 'figma', 'languages'],
    },
    {
      category: 'Software development projects',
      title: 'Complete Live Products vs. In-Development vs. Prototypes',
      content:
        'LIVE PLATFORMS: Jambyte (https://jambyte.vercel.app — JAMB UTME prep & AI-assisted learning), Datamesolution Technologies (https://datamesolution.ng & https://datamesolution.com — 13,840 users), Datamesolution Finance (https://datamefinance.ai.studio — personal & SME finance), BizMIO (https://bizmio.ai.studio — editorial business ledger & WhatsApp workflows), Dwellingly formerly KoraNest (https://dwellingly.ai.studio — rental infrastructure, live under active development), Davimart Provisions (retail operations). IN DEVELOPMENT / CONCEPT: MentorGrid (frontend tutorial & mentorship), SkillPath AI (adaptive learning), Ajo & Association Thrift App, AI Assistant for Vendors, Self-Healing Project, ActionAI (Talent Nation challenge). UX/UI PROTOTYPES: DreamFund, Brainbench Website, Airbnb Landing Redesign, PiggyVest Landing Redesign.',
      summary: 'Strict distinction between shipped apps, active builds, concepts, and prototypes.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['projects', 'jambyte', 'bizmio', 'dwellingly', 'portfolio'],
    },
    {
      category: 'AI and technology interests',
      title: 'Academic Research & Applied AI Systems',
      content:
        'Research portfolio includes: (1) M.Tech Multi-Agent System Framework for Precision Crop Management and Resource Optimization in Southwestern Nigeria (June 2026, in progress, supervised by Dr. Akinbo Racheal); (2) B.Tech Mobile Alert System for Disseminating Lassa Fever Outbreak Information (Dec 2023, group coordinator & writer); (3) Database Performance Tuning term study (Mar 2026); (4) IoT-Based Air Pollution Monitoring System (Feb 2026). Actively focused on grounded AI engineering, RAG, digital twins, and predictive anomaly detection.',
      summary: 'Research studies and long-term AI engineering specialization.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['ai-engineering', 'multi-agent', 'research', 'rag', 'iot'],
    },
    {
      category: 'Achievements and certifications',
      title: 'Verified Scholarships, Awards & Certifications',
      content:
        'SCHOLARSHIPS & AWARDS: MTN Foundation ICT Scholar (2020–2024), Federal Government Scholarship Board Award (2022–2023), 4× Dean’s List Recognition (FUTA), Nigeria Tech Expo Top 10 Team FUTA (2023), Unity Bank Corpreneurship Challenge Participant (NYSC 2024), World Bank-Supported Digital Training Contributor (700+ trained at Brainbench). CERTIFICATIONS: Product Design & UX (Axia Africa, 2025), Machine Learning / Intro to GenAI (Udacity, 2025), AI & ML Foundations (ALX/AWS, 2025), AI Career Essentials & VA (ALX Africa, 2024–2025), Data Analytics/UX/Cybersecurity/Python (Coursera & Google, 2023–2024), Python/JS/Cybersecurity/IoT (Cisco, 2023), Meta × MTN ICT Business Skills (2023), UI/UX & Web Dev (Brainbench, 2024), Google UX Design Professional Certificate (In Progress).',
      summary: 'Verified awards, scholarships, and 9 professional certifications.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['achievements', 'scholarships', 'certifications', 'mtn', 'axia'],
    },
    {
      category: 'Leadership and teaching experience',
      title: 'Technology Educator, Mentor & Community Stewardship',
      content:
        'Trained 700+ participants at Brainbench under a World Bank-supported program (2024–2025) and 100+ developers/3MTT fellows at Kinplus Technologies (2026–Present). Sustained stewardship roles: Academic Coordinator WCCRM Ekiti (Present), Treasurer WCCRM FUTA (2023–2024), Secretary WCCRM FUTA (2019–2022), NYSC OBS Media Studio IT Volunteer (2024), and Church ICT & Media Team Volunteer (2018–Present).',
      summary: 'Teaching track record and community leadership.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['teaching', 'leadership', 'mentorship', 'wccrm'],
    },
    {
      category: 'Personal values and principles',
      title: 'Core Working Principles & Verified Public Links',
      content:
        'Build practical software grounded in human utility, data discipline, and service. Prioritize truthfulness over hype, distinguish live shipped work from active development and concepts, and respect privacy. Official public links — GitHub: https://github.com/Docziet · Portfolio Repo: https://github.com/Docziet/david-okereke-portfolio · LinkedIn: https://www.linkedin.com/in/davidokereke/ · Legacy Portfolio: https://docziet.github.io/Personalsite · Facebook: https://www.facebook.com/D.okedav/. Downloadable CVs (AI, Technical, IT, MTN Short) are available on the main landing page.',
      summary: 'Working principles and verified public social/portfolio links.',
      visibility: 'public',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['values', 'links', 'github', 'linkedin'],
    },
    {
      category: 'Communication preferences',
      title: 'Digital Twin Tone & Representation Rules',
      content:
        'Friendly and approachable, intelligent and analytical, professional when necessary, natural and conversational, clear and practical, confident without arrogance, and respectful. Never claim to literally be David or invent facts. Keep private phone numbers, emails, and internal workspace records out of public responses unless David approves.',
      summary: 'How DavidOkereke AI communicates.',
      visibility: 'private',
      source: 'Owner verified brief',
      recordedDate: '2026-12-25',
      tags: ['tone', 'style'],
    },
    {
      category: 'Career ambitions',
      title: 'Long-Term Engineering Direction',
      content:
        'Immediate focus: Frontend & Product Engineering roles and internships. Long-term direction: AI Engineering & Predictive Systems (Python, FastAPI, RAG grounding, anomaly detection, multi-agent architectures).',
      summary: 'Private career trajectory notes.',
      visibility: 'private',
      source: 'GitHub Portfolio Import (Docziet/david-okereke-portfolio)',
      recordedDate: '2026-12-25',
      tags: ['career', 'ambitions', 'ai-engineering'],
    },
    {
      category: 'Short-term and long-term goals',
      title: 'Digital Twin Rollout Priorities',
      content:
        'Short-term: verify imported portfolio facts and 3D digital twin presentation, attach real Google Drive URLs to academic papers, configure Twilio WhatsApp Sandbox, and test approval workflows. Long-term: Gmail/Calendar integration, voice notes, and multi-provider AI routing.',
      summary: 'Private roadmap priorities.',
      visibility: 'private',
      source: 'System initialization',
      recordedDate: '2026-12-25',
      tags: ['goals', 'roadmap'],
    },
    {
      category: 'Important decisions and experiences',
      title: 'Architecture Decision: Cloud SQL + Drizzle + Approval Autonomy',
      content:
        'Selected Google Cloud SQL for PostgreSQL (with pgvector 0.8.7), Drizzle ORM, and Firebase Auth for portability and strict private/public separation. Adopted an explicit Level 3 approval model so external actions never fire automatically.',
      summary: 'Recorded technical architecture decision.',
      visibility: 'private',
      source: 'Owner architecture approval',
      recordedDate: '2026-12-25',
      tags: ['architecture', 'decision'],
    },
  ];

  for (const entry of verifiedKnowledge) {
    const existing = await db
      .select({ id: knowledgeEntries.id })
      .from(knowledgeEntries)
      .where(and(eq(knowledgeEntries.ownerId, owner.id), eq(knowledgeEntries.title, entry.title)))
      .limit(1);

    if (existing[0]) {
      await db
        .update(knowledgeEntries)
        .set({
          category: entry.category,
          content: entry.content,
          summary: entry.summary,
          visibility: entry.visibility,
          source: entry.source,
          recordedDate: entry.recordedDate,
          tags: entry.tags,
          updatedAt: new Date(),
        })
        .where(eq(knowledgeEntries.id, existing[0].id));
    } else {
      await db.insert(knowledgeEntries).values({
        ownerId: owner.id,
        ...entry,
      });
    }
  }

  // Three-layer Memories (idempotent sync with import marker)
  const existingImportMemo = await db
    .select({ id: memories.id })
    .from(memories)
    .where(and(eq(memories.ownerId, owner.id), eq(memories.source, PORTFOLIO_SYNC_MARKER)))
    .limit(1);

  if (existingImportMemo.length === 0) {
    await db.insert(memories).values([
      {
        ownerId: owner.id,
        layer: 'permanent',
        visibility: 'public',
        content:
          'Verified metrics: Datamesolution Technologies serves 13,840 users (Dec 2026; 5k in 2023, 10k in 2025) tracked separately from 1,000+ Play Store downloads. David trained 700+ learners at Brainbench and 100+ devs/3MTT fellows at Kinplus Technologies.',
        source: PORTFOLIO_SYNC_MARKER,
        confidence: 100,
      },
      {
        ownerId: owner.id,
        layer: 'episodic',
        visibility: 'private',
        content:
          '2026-12-25: Imported all verified portfolio records, 20 live product screenshots, 4 CV PDFs, testimonials, and 9 studio portraits from github.com/Docziet/david-okereke-portfolio and user attachments, plus launched the interactive 3D virtual twin.',
        source: PORTFOLIO_SYNC_MARKER,
        confidence: 100,
      },
    ]);
  }

  // Initial Memories if totally empty
  const existingMemories = await db
    .select({ id: memories.id })
    .from(memories)
    .where(eq(memories.ownerId, owner.id))
    .limit(1);

  if (existingMemories.length === 0) {
    await db.insert(memories).values([
      {
        ownerId: owner.id,
        layer: 'permanent',
        visibility: 'private',
        content:
          'David requires strict truthfulness: never invent employment history, certifications, or project metrics, and clearly separate active products from concepts.',
        source: 'Owner operating rules',
        confidence: 100,
      },
      {
        ownerId: owner.id,
        layer: 'working',
        visibility: 'private',
        content:
          'Active priority: refine Twilio WhatsApp setup and keep public vs private retrieval strictly isolated.',
        source: 'Workspace initialization',
        confidence: 95,
      },
    ]);
  }

  // Permissions Matrix
  const existingPerms = await db
    .select({ id: permissions.id })
    .from(permissions)
    .where(eq(permissions.ownerId, owner.id))
    .limit(1);

  if (existingPerms.length === 0) {
    await db.insert(permissions).values([
      {
        ownerId: owner.id,
        scopeKey: 'public_web_read',
        environment: 'public',
        level: 'level_1_read',
        description: 'Read verified public biography, education, skills, and project highlights only.',
        enabled: true,
      },
      {
        ownerId: owner.id,
        scopeKey: 'whatsapp_public_read',
        environment: 'whatsapp_public',
        level: 'level_1_read',
        description: 'Respond to external WhatsApp senders using public-only context.',
        enabled: true,
      },
      {
        ownerId: owner.id,
        scopeKey: 'private_web_prepare',
        environment: 'private',
        level: 'level_2_prepare',
        description: 'Draft plans, summaries, emails, and suggested tasks inside David’s private workspace.',
        enabled: true,
      },
      {
        ownerId: owner.id,
        scopeKey: 'private_execute_with_approval',
        environment: 'private',
        level: 'level_3_execute',
        description: 'Mutate records or dispatch external actions strictly after explicit owner approval.',
        enabled: true,
      },
    ]);
  }

  // Integrations Registry
  const existingIntegrations = await db
    .select({ id: integrations.id })
    .from(integrations)
    .where(eq(integrations.ownerId, owner.id))
    .limit(1);

  if (existingIntegrations.length === 0) {
    await db.insert(integrations).values([
      {
        ownerId: owner.id,
        providerKey: 'gemini_ai',
        name: 'Gemini AI Engine',
        category: 'ai',
        status: process.env['GEMINI_API_KEY'] ? 'connected' : 'requires_env',
        description: 'Primary LLM & embedding provider via modular Interactions API abstraction.',
        configSummary: { model: 'gemini-helium', embeddings: 'gemini-embedding-2 (768d)' },
      },
      {
        ownerId: owner.id,
        providerKey: 'twilio_whatsapp',
        name: 'Twilio WhatsApp',
        category: 'messaging',
        status:
          process.env['TWILIO_ACCOUNT_SID'] && process.env['TWILIO_AUTH_TOKEN']
            ? 'connected'
            : 'requires_env',
        description: 'Inbound/outbound WhatsApp webhook with HMAC-SHA1 signature verification.',
        configSummary: { webhook: '/api/webhooks/twilio/whatsapp', mode: 'Sandbox / Production' },
      },
      {
        ownerId: owner.id,
        providerKey: 'gcs_storage',
        name: 'Google Cloud Storage',
        category: 'storage',
        status: process.env['GCS_BUCKET_NAME'] ? 'connected' : 'planned',
        description: 'Pluggable object storage adapter for original uploaded binary files.',
        configSummary: { activeFallback: 'PostgreSQL inline metadata & chunks' },
      },
      {
        ownerId: owner.id,
        providerKey: 'google_workspace',
        name: 'Gmail & Google Calendar',
        category: 'productivity',
        status: 'planned',
        description: 'Scheduled for a future release under Level 3 approval-gated execution.',
        configSummary: { phase: 'Future release' },
      },
    ]);
  }

  // Initial Private Tasks
  const existingTasks = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(eq(tasks.ownerId, owner.id))
    .limit(1);

  if (existingTasks.length === 0) {
    await db.insert(tasks).values([
      {
        ownerId: owner.id,
        title: 'Attach Google Drive links to the 4 published academic research papers',
        description: 'Add verified thesis/paper URLs inside Knowledge Base.',
        priority: 'high',
        status: 'todo',
        source: 'portfolio-import',
      },
      {
        ownerId: owner.id,
        title: 'Configure Twilio WhatsApp Sandbox credentials',
        description: 'Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and authorized private phone number in Secrets.',
        priority: 'medium',
        status: 'todo',
        source: 'onboarding',
      },
      {
        ownerId: owner.id,
        title: 'Review imported Datamesolution & Jambyte entries in Knowledge Base',
        description: 'Confirm all imported descriptions and live links match latest production state.',
        priority: 'medium',
        status: 'in_progress',
        source: 'portfolio-import',
      },
    ]);
  }

  // Initial Pending Action Request
  const existingActions = await db
    .select({ id: actionRequests.id })
    .from(actionRequests)
    .where(eq(actionRequests.ownerId, owner.id))
    .limit(1);

  if (existingActions.length === 0) {
    await db.insert(actionRequests).values({
      ownerId: owner.id,
      actionType: 'create_task',
      permissionLevel: 'level_3_execute',
      title: 'Add follow-up task: Audit public representative answers',
      summary:
        'Test 5 visitor-style questions in the Public Representative view to confirm no private context or unverified claims appear.',
      payload: {
        title: 'Run public representative truthfulness & privacy check',
        description: 'Ask about FUTA, Datamesolution metrics, live apps vs concepts, and verify private tasks are blocked.',
        priority: 'high',
      },
      status: 'pending',
    });
  }
}
