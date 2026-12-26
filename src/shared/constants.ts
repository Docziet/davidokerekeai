export const KNOWLEDGE_CATEGORIES = [
  'Personal identity and biography',
  'Education and academic background',
  'Professional experience',
  'Entrepreneurship and business activities',
  'Technical skills and competencies',
  'Software development projects',
  'AI and technology interests',
  'Achievements and certifications',
  'Leadership and teaching experience',
  'Personal values and principles',
  'Communication preferences',
  'Career ambitions',
  'Short-term and long-term goals',
  'Important decisions and experiences',
] as const;

export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number];

export type VisibilityScope = 'public' | 'private';
export type EnvironmentMode = 'public' | 'private';
export type MemoryLayer = 'permanent' | 'working' | 'episodic';
export type ProjectStatus = 'completed' | 'ongoing' | 'concept';
export type PermissionLevel = 'level_1_read' | 'level_2_prepare' | 'level_3_execute';
export type ActionStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export const PROJECT_IMAGES = {
  heroStudio: '/src/assets/images/hero_digital_twin_1798239097025.jpg',
  davidPortrait: '/assets/david-3d-avatar.jpg',
  datamesolution: '/portfolio/portraits/datame.jpg',
  utmeAssist: '/portfolio/screenshots/jambyte_97051305.png',
  datameFinance: '/portfolio/screenshots/datamefinance__2__c73ace88.png',
  bizmio: '/portfolio/screenshots/bizmio_496e8e57.PNG',
  dwellingly: '/portfolio/screenshots/Koranest1_d7bda0cb.PNG',
} as const;

export const PERMISSION_LEVEL_LABELS: Record<PermissionLevel, string> = {
  level_1_read: 'Level 1 — Read',
  level_2_prepare: 'Level 2 — Prepare',
  level_3_execute: 'Level 3 — Execute with Approval',
};

export const PUBLIC_SUGGESTED_QUESTIONS = [
  'Who is David Okereke Chidozie?',
  'Tell me about his education at FUTA.',
  'What is Datamesolution Technologies?',
  'Which projects are live versus concepts?',
  'What are his technical skills and AI interests?',
  'How can I collaborate or reach David?',
] as const;
