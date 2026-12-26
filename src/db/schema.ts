import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  uuid,
  vector,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const EMBEDDING_DIMENSIONS = 768;

// 1. User / Owner Profiles
export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('visitor'), // 'owner' | 'visitor'
  headline: text('headline').default(''),
  bio: text('bio').default(''),
  location: text('location').default('Nigeria'),
  education: text('education').default(''),
  avatarUrl: text('avatar_url').default(''),
  portfolioUrl: text('portfolio_url').default(''),
  githubUrl: text('github_url').default(''),
  linkedinUrl: text('linkedin_url').default(''),
  personalityConfig: jsonb('personality_config').$type<{
    tone: string;
    traits: string[];
    rules: string[];
    publicDisclosure: string;
  }>().default({
    tone: 'Friendly, analytical, clear, and professional when appropriate',
    traits: [
      'Friendly and approachable',
      'Intelligent and analytical',
      'Natural and conversational',
      'Clear and practical',
      'Confident without arrogance',
      'Respectful and thoughtful',
    ],
    rules: [
      'Never claim to literally be David Okereke or pretend to have human feelings.',
      'Always identify transparently as David Okereke’s AI digital twin.',
      'Never invent qualifications, employment history, achievements, or project outcomes.',
      'Distinguish completed projects from ongoing projects and concepts.',
      'Admit uncertainty when information is not in verified knowledge.',
    ],
    publicDisclosure:
      'You are interacting with DavidOkereke AI, the digital representation of David Okereke Chidozie — not David himself.',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Structured Personal Knowledge Entries (14 categories)
export const knowledgeEntries = pgTable(
  'knowledge_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    summary: text('summary').default(''),
    visibility: text('visibility').notNull().default('private'), // 'public' | 'private'
    source: text('source').notNull().default('Owner seed profile'),
    verified: boolean('verified').notNull().default(true),
    isOutdated: boolean('is_outdated').notNull().default(false),
    recordedDate: text('recorded_date').notNull().default('2026-12-25'),
    tags: jsonb('tags').$type<string[]>().default([]),
    embedding: vector('embedding', { dimensions: EMBEDDING_DIMENSIONS }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('knowledge_visibility_idx').on(table.visibility),
    index('knowledge_category_idx').on(table.category),
  ]
);

// 3. Uploaded Documents (Metadata + Pluggable Storage Reference)
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull().default('text/plain'),
    sizeBytes: integer('size_bytes').notNull().default(0),
    storageProvider: text('storage_provider').notNull().default('postgres'), // 'postgres' | 'gcs'
    storageKey: text('storage_key').default(''),
    visibility: text('visibility').notNull().default('private'), // 'public' | 'private'
    status: text('status').notNull().default('indexed'), // 'processing' | 'indexed' | 'error'
    rawContent: text('raw_content').default(''),
    chunkCount: integer('chunk_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('documents_visibility_idx').on(table.visibility)]
);

// 4. Extracted Document Chunks + pgvector Embeddings
export const documentChunks = pgTable(
  'document_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    documentId: uuid('document_id')
      .references(() => documents.id, { onDelete: 'cascade' })
      .notNull(),
    ownerId: uuid('owner_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    tokenEstimate: integer('token_estimate').notNull().default(0),
    visibility: text('visibility').notNull().default('private'), // 'public' | 'private'
    embedding: vector('embedding', { dimensions: EMBEDDING_DIMENSIONS }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('doc_chunks_visibility_idx').on(table.visibility),
    index('doc_chunks_document_idx').on(table.documentId),
  ]
);

// 5. Three-Layer Memory System (permanent | working | episodic)
export const memories = pgTable(
  'memories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    layer: text('layer').notNull(), // 'permanent' | 'working' | 'episodic'
    visibility: text('visibility').notNull().default('private'), // 'public' | 'private'
    content: text('content').notNull(),
    source: text('source').notNull().default('Manual entry'),
    confidence: integer('confidence').notNull().default(100), // 0..100
    isConflict: boolean('is_conflict').notNull().default(false),
    conflictNote: text('conflict_note').default(''),
    supersededById: uuid('superseded_by_id'),
    embedding: vector('embedding', { dimensions: EMBEDDING_DIMENSIONS }),
    lastAccessedAt: timestamp('last_accessed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('memories_layer_idx').on(table.layer),
    index('memories_visibility_idx').on(table.visibility),
  ]
);

// 6. Conversations (Web & WhatsApp, Private & Public)
export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').references(() => profiles.id, { onDelete: 'set null' }),
    environment: text('environment').notNull(), // 'private' | 'public'
    channel: text('channel').notNull().default('web'), // 'web' | 'whatsapp'
    title: text('title').notNull().default('New Conversation'),
    externalSenderId: text('external_sender_id'), // WhatsApp sender or public session token hash
    visitorName: text('visitor_name'),
    previousInteractionId: text('previous_interaction_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('conversations_env_idx').on(table.environment),
    index('conversations_channel_idx').on(table.channel),
  ]
);

// 7. Messages
export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'user' | 'assistant' | 'system'
    content: text('content').notNull(),
    model: text('model'),
    promptTokens: integer('prompt_tokens').default(0),
    completionTokens: integer('completion_tokens').default(0),
    retrievedContextCount: integer('retrieved_context_count').default(0),
    citations: jsonb('citations').$type<Array<{ type: string; title: string; source: string }>>().default([]),
    deliveryStatus: text('delivery_status').default('sent'), // 'sent' | 'delivered' | 'failed'
    externalMessageId: text('external_message_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('messages_conversation_idx').on(table.conversationId)]
);

// 8. Projects
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    tagline: text('tagline').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull().default('Product Engineering'),
    status: text('status').notNull().default('ongoing'), // 'completed' | 'ongoing' | 'concept'
    visibility: text('visibility').notNull().default('public'), // 'public' | 'private'
    role: text('role').notNull().default('Founder & Engineer'),
    timeline: text('timeline').notNull().default('Active'),
    techStack: jsonb('tech_stack').$type<string[]>().default([]),
    highlights: jsonb('highlights').$type<string[]>().default([]),
    url: text('url').default(''),
    repoUrl: text('repo_url').default(''),
    imageUrl: text('image_url').default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('projects_visibility_idx').on(table.visibility)]
);

// 9. Private Personal Tasks (Never exposed publicly)
export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description').default(''),
  priority: text('priority').notNull().default('medium'), // 'low' | 'medium' | 'high'
  status: text('status').notNull().default('todo'), // 'todo' | 'in_progress' | 'done'
  dueDate: text('due_date'),
  source: text('source').default('manual'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 10. Contacts & Collaboration Enquiries
export const contacts = pgTable('contacts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id').references(() => profiles.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  organization: text('organization').default(''),
  phone: text('phone').default(''),
  inquiryType: text('inquiry_type').notNull().default('collaboration'),
  message: text('message').notNull(),
  source: text('source').notNull().default('public_web'), // 'public_web' | 'whatsapp' | 'manual'
  isAuthorizedPrivate: boolean('is_authorized_private').notNull().default(false),
  status: text('status').notNull().default('new'), // 'new' | 'reviewed' | 'replied' | 'archived'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 11. Permissions Matrix (Three-Level Model)
export const permissions = pgTable('permissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  scopeKey: text('scope_key').notNull().unique(),
  environment: text('environment').notNull(), // 'private' | 'public' | 'whatsapp_private' | 'whatsapp_public'
  level: text('level').notNull(), // 'level_1_read' | 'level_2_prepare' | 'level_3_execute'
  description: text('description').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 12. Action Requests (Approval-Based Execution Engine)
export const actionRequests = pgTable('action_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  conversationId: uuid('conversation_id').references(() => conversations.id, { onDelete: 'set null' }),
  actionType: text('action_type').notNull(), // 'draft_email' | 'create_task' | 'update_project' | 'save_memory' | 'send_whatsapp_followup' | 'schedule_event'
  permissionLevel: text('permission_level').notNull().default('level_3_execute'), // 'level_1_read' | 'level_2_prepare' | 'level_3_execute'
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'executed' | 'failed'
  decisionNote: text('decision_note').default(''),
  decidedAt: timestamp('decided_at'),
  executedAt: timestamp('executed_at'),
  executionResult: jsonb('execution_result').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 13. Immutable Action Audit Logs
export const actionLogs = pgTable('action_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id').references(() => profiles.id, { onDelete: 'set null' }),
  actionRequestId: uuid('action_request_id').references(() => actionRequests.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email').default('public-visitor'),
  actorRole: text('actor_role').notNull().default('visitor'),
  environment: text('environment').notNull().default('private'),
  action: text('action').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id').default(''),
  outcome: text('outcome').notNull().default('success'), // 'success' | 'denied' | 'error'
  details: jsonb('details').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Integrations Registry
export const integrations = pgTable('integrations', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  providerKey: text('provider_key').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'ai' | 'messaging' | 'storage' | 'productivity'
  status: text('status').notNull().default('planned'), // 'connected' | 'requires_env' | 'planned'
  description: text('description').notNull(),
  configSummary: jsonb('config_summary').$type<Record<string, string>>().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. User Preferences
export const userPreferences = pgTable('user_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  theme: text('theme').notNull().default('dark'), // 'light' | 'dark' | 'system'
  defaultModel: text('default_model').notNull().default('gemini-helium'),
  thinkingLevel: text('thinking_level').notNull().default('low'),
  communicationTone: text('communication_tone').notNull().default('balanced'),
  publicGreeting: text('public_greeting')
    .notNull()
    .default(
      "Hello — I'm DavidOkereke AI, the digital representation of David Okereke Chidozie. Ask me about his background, projects, Datamesolution Technologies, skills, or collaboration inquiries."
    ),
  privateGreeting: text('private_greeting')
    .notNull()
    .default(
      'Welcome back, David. Your private knowledge base, active projects, tasks, and three-layer memory are ready.'
    ),
  authorizedWhatsappNumbers: jsonb('authorized_whatsapp_numbers').$type<string[]>().default([]),
  requireApprovalForWrites: boolean('require_approval_for_writes').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 16. AI Usage & Token Monitoring
export const usageLogs = pgTable('usage_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id').references(() => profiles.id, { onDelete: 'set null' }),
  environment: text('environment').notNull(), // 'private' | 'public'
  channel: text('channel').notNull().default('web'), // 'web' | 'whatsapp'
  provider: text('provider').notNull().default('gemini'),
  model: text('model').notNull().default('gemini-helium'),
  promptTokens: integer('prompt_tokens').notNull().default(0),
  completionTokens: integer('completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  latencyMs: integer('latency_ms').notNull().default(0),
  status: text('status').notNull().default('ok'), // 'ok' | 'error'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const profilesRelations = relations(profiles, ({ many, one }) => ({
  knowledgeEntries: many(knowledgeEntries),
  documents: many(documents),
  memories: many(memories),
  projects: many(projects),
  tasks: many(tasks),
  conversations: many(conversations),
  actionRequests: many(actionRequests),
  preferences: one(userPreferences),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  owner: one(profiles, { fields: [documents.ownerId], references: [profiles.id] }),
  chunks: many(documentChunks),
}));

export const documentChunksRelations = relations(documentChunks, ({ one }) => ({
  document: one(documents, { fields: [documentChunks.documentId], references: [documents.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  owner: one(profiles, { fields: [conversations.ownerId], references: [profiles.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
}));
