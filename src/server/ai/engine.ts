import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  conversations,
  documentChunks,
  knowledgeEntries,
  memories,
  messages,
  profiles,
  projects,
  tasks,
  usageLogs,
  userPreferences,
} from '../../db/schema.ts';
import {
  buildSystemInstruction,
  filterContextByEnvironment,
  type AccessScope,
  type RetrievableContextItem,
} from './context-guard.ts';
import { getAIProvider } from './gemini-provider.ts';

function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function lexicalScore(queryTokens: string[], text: string): number {
  if (queryTokens.length === 0) return 0;
  const hay = text.toLowerCase();
  let hits = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) hits += 1;
  }
  return hits / queryTokens.length;
}

/**
 * Shared RAG context retrieval across PostgreSQL + pgvector embeddings with
 * strict database-level scope enforcement (`visibility = 'public'` for public).
 */
export async function retrieveContextForQuery(
  query: string,
  environment: AccessScope,
  ownerId?: string
): Promise<RetrievableContextItem[]> {
  const ai = getAIProvider();
  const queryEmbedding = await ai.embedText(query);
  const queryTokens = tokenizeQuery(query);
  const items: RetrievableContextItem[] = [];

  // 1. Knowledge Entries (strict SQL visibility filter for public requests)
  const knowledgeWhere =
    environment === 'public'
      ? eq(knowledgeEntries.visibility, 'public')
      : ownerId
        ? eq(knowledgeEntries.ownerId, ownerId)
        : undefined;

  const knowledgeRows = await db
    .select({
      id: knowledgeEntries.id,
      title: knowledgeEntries.title,
      content: knowledgeEntries.content,
      category: knowledgeEntries.category,
      source: knowledgeEntries.source,
      visibility: knowledgeEntries.visibility,
      recordedDate: knowledgeEntries.recordedDate,
      isOutdated: knowledgeEntries.isOutdated,
      distance: queryEmbedding
        ? sql<number>`CASE WHEN ${knowledgeEntries.embedding} IS NOT NULL THEN ${knowledgeEntries.embedding} <=> ${JSON.stringify(queryEmbedding)}::vector ELSE NULL END`
        : sql<number>`NULL`,
    })
    .from(knowledgeEntries)
    .where(knowledgeWhere)
    .orderBy(desc(knowledgeEntries.verified), desc(knowledgeEntries.updatedAt))
    .limit(40);

  for (const row of knowledgeRows) {
    if (row.isOutdated && environment === 'public') continue;
    const vectorScore =
      row.distance !== null && row.distance !== undefined ? Math.max(0, 1 - Number(row.distance)) : 0;
    const lex = lexicalScore(queryTokens, `${row.title} ${row.category} ${row.content}`);
    const score = queryEmbedding && row.distance !== null ? vectorScore * 0.72 + lex * 0.28 : lex + 0.1;
    items.push({
      id: row.id,
      type: 'knowledge',
      title: row.title,
      content: row.content,
      source: row.source,
      category: row.category,
      visibility: row.visibility === 'public' ? 'public' : 'private',
      recordedDate: row.recordedDate,
      score,
    });
  }

  // 2. Projects (strict SQL visibility filter for public requests)
  const projectWhere =
    environment === 'public'
      ? eq(projects.visibility, 'public')
      : ownerId
        ? eq(projects.ownerId, ownerId)
        : undefined;

  const projectRows = await db
    .select()
    .from(projects)
    .where(projectWhere)
    .orderBy(asc(projects.sortOrder), desc(projects.updatedAt))
    .limit(15);

  for (const row of projectRows) {
    const content = `${row.tagline}. ${row.description} Role: ${row.role}. Timeline: ${row.timeline}. Status: ${row.status}. Stack: ${(row.techStack ?? []).join(', ')}.`;
    const lex = lexicalScore(queryTokens, `${row.name} ${row.category} ${content}`);
    items.push({
      id: row.id,
      type: 'project',
      title: row.name,
      content,
      source: 'Projects Registry',
      category: row.category,
      status: row.status,
      visibility: row.visibility === 'public' ? 'public' : 'private',
      score: lex + (queryTokens.some((t) => row.name.toLowerCase().includes(t)) ? 0.5 : 0.08),
    });
  }

  // 3. Memories (three-layer: permanent | working | episodic)
  const memoryWhere =
    environment === 'public'
      ? and(eq(memories.visibility, 'public'), eq(memories.layer, 'permanent'), isNull(memories.supersededById))
      : ownerId
        ? and(eq(memories.ownerId, ownerId), isNull(memories.supersededById))
        : isNull(memories.supersededById);

  const memoryRows = await db
    .select({
      id: memories.id,
      layer: memories.layer,
      visibility: memories.visibility,
      content: memories.content,
      source: memories.source,
      confidence: memories.confidence,
      distance: queryEmbedding
        ? sql<number>`CASE WHEN ${memories.embedding} IS NOT NULL THEN ${memories.embedding} <=> ${JSON.stringify(queryEmbedding)}::vector ELSE NULL END`
        : sql<number>`NULL`,
    })
    .from(memories)
    .where(memoryWhere)
    .orderBy(desc(memories.confidence), desc(memories.updatedAt))
    .limit(30);

  for (const row of memoryRows) {
    const vectorScore =
      row.distance !== null && row.distance !== undefined ? Math.max(0, 1 - Number(row.distance)) : 0;
    const lex = lexicalScore(queryTokens, row.content);
    const layerBonus = row.layer === 'permanent' ? 0.12 : row.layer === 'working' ? 0.1 : 0.05;
    const score = (queryEmbedding && row.distance !== null ? vectorScore * 0.72 + lex * 0.28 : lex) + layerBonus;
    items.push({
      id: row.id,
      type: 'memory',
      title: `${row.layer.charAt(0).toUpperCase()}${row.layer.slice(1)} Memory`,
      content: row.content,
      source: row.source,
      layer: row.layer === 'working' || row.layer === 'episodic' ? row.layer : 'permanent',
      visibility: row.visibility === 'public' ? 'public' : 'private',
      score,
    });
  }

  // 4. Document Chunks (strict SQL visibility filter)
  const chunkWhere =
    environment === 'public'
      ? eq(documentChunks.visibility, 'public')
      : ownerId
        ? eq(documentChunks.ownerId, ownerId)
        : undefined;

  const chunkRows = await db
    .select({
      id: documentChunks.id,
      content: documentChunks.content,
      visibility: documentChunks.visibility,
      chunkIndex: documentChunks.chunkIndex,
      distance: queryEmbedding
        ? sql<number>`CASE WHEN ${documentChunks.embedding} IS NOT NULL THEN ${documentChunks.embedding} <=> ${JSON.stringify(queryEmbedding)}::vector ELSE NULL END`
        : sql<number>`NULL`,
    })
    .from(documentChunks)
    .where(chunkWhere)
    .orderBy(desc(documentChunks.createdAt))
    .limit(20);

  for (const row of chunkRows) {
    const vectorScore =
      row.distance !== null && row.distance !== undefined ? Math.max(0, 1 - Number(row.distance)) : 0;
    const lex = lexicalScore(queryTokens, row.content);
    const score = queryEmbedding && row.distance !== null ? vectorScore * 0.72 + lex * 0.28 : lex;
    if (score > 0.05) {
      items.push({
        id: row.id,
        type: 'document_chunk',
        title: `Document Chunk #${row.chunkIndex + 1}`,
        content: row.content,
        source: 'Uploaded Knowledge Document',
        visibility: row.visibility === 'public' ? 'public' : 'private',
        score,
      });
    }
  }

  // 5. Private-only active task snapshot
  if (environment === 'private' && ownerId) {
    const activeTasks = await db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, ownerId))
      .orderBy(desc(tasks.updatedAt))
      .limit(8);
    if (activeTasks.length > 0) {
      items.push({
        id: 'private-tasks-summary',
        type: 'memory',
        layer: 'working',
        title: 'Current Personal Tasks',
        content: activeTasks
          .map((t) => `[${t.status} | ${t.priority}] ${t.title}${t.dueDate ? ` (due ${t.dueDate})` : ''}`)
          .join('\n'),
        source: 'Private Task Manager',
        visibility: 'private',
        score: queryTokens.some((t) => ['task', 'todo', 'plan', 'day', 'today', 'priority', 'due'].includes(t)) ? 0.9 : 0.2,
      });
    }
  }

  // Belt-and-suspenders pure policy filter before returning context
  const guarded = filterContextByEnvironment(items, environment);
  return guarded.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 12);
}

export async function getPrimaryOwnerProfile() {
  const owners = await db
    .select()
    .from(profiles)
    .where(eq(profiles.role, 'owner'))
    .limit(1);
  return owners[0] ?? null;
}

export interface RunTwinChatInput {
  environment: AccessScope;
  channel: 'web' | 'whatsapp';
  userMessage: string;
  conversationId?: string;
  ownerId?: string;
  externalSenderId?: string;
  visitorName?: string;
  onDelta?: (chunk: string) => void;
}

export interface RunTwinChatOutput {
  conversationId: string;
  assistantMessageId: string;
  reply: string;
  model: string;
  citations: Array<{ type: string; title: string; source: string }>;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number; latencyMs: number };
}

/**
 * Central shared intelligence engine serving BOTH Private and Public environments
 * across BOTH Web and Twilio WhatsApp channels.
 */
export async function runTwinChat(input: RunTwinChatInput): Promise<RunTwinChatOutput> {
  const owner = input.ownerId
    ? (await db.select().from(profiles).where(eq(profiles.id, input.ownerId)).limit(1))[0]
    : await getPrimaryOwnerProfile();

  const prefs = owner
    ? (await db.select().from(userPreferences).where(eq(userPreferences.ownerId, owner.id)).limit(1))[0]
    : undefined;

  // Ensure or create conversation strictly bound to environment
  let convId = input.conversationId;
  if (convId) {
    const existing = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.environment, input.environment)))
      .limit(1);
    if (!existing[0]) {
      convId = undefined;
    }
  }

  if (!convId) {
    const title = input.userMessage.slice(0, 60) + (input.userMessage.length > 60 ? '...' : '');
    const [created] = await db
      .insert(conversations)
      .values({
        ownerId: input.environment === 'private' ? owner?.id ?? null : null,
        environment: input.environment,
        channel: input.channel,
        title: title || 'New Conversation',
        externalSenderId: input.externalSenderId ?? null,
        visitorName: input.visitorName ?? null,
      })
      .returning();
    convId = created.id;
  }

  // Load recent conversation history strictly from this conversation ID
  const historyRows = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, convId))
    .orderBy(desc(messages.createdAt))
    .limit(10);

  const history = historyRows
    .reverse()
    .filter((m): m is { role: 'user' | 'assistant'; content: string } => m.role === 'user' || m.role === 'assistant');

  // Persist user message
  await db.insert(messages).values({
    conversationId: convId,
    role: 'user',
    content: input.userMessage,
    deliveryStatus: 'delivered',
  });

  // Retrieve strictly scoped context
  const retrieved = await retrieveContextForQuery(input.userMessage, input.environment, owner?.id);
  const personality = owner?.personalityConfig ?? undefined;

  const systemInstruction = buildSystemInstruction({
    environment: input.environment,
    channel: input.channel,
    tone: prefs?.communicationTone ?? personality?.tone,
    traits: personality?.traits,
    rules: personality?.rules,
    publicDisclosure: personality?.publicDisclosure,
    contextItems: retrieved,
  });

  const ai = getAIProvider();
  const model = prefs?.defaultModel ?? 'gemini-helium';
  const thinkingLevel: 'minimal' | 'low' | 'medium' | 'high' =
    prefs?.thinkingLevel === 'minimal' ||
    prefs?.thinkingLevel === 'low' ||
    prefs?.thinkingLevel === 'medium' ||
    prefs?.thinkingLevel === 'high'
      ? prefs.thinkingLevel
      : 'low';

  let result;
  try {
    const reqPayload = {
      model,
      systemInstruction,
      history,
      userMessage: input.userMessage,
      thinkingLevel,
    };
    result = input.onDelta ? await ai.streamText(reqPayload, input.onDelta) : await ai.generateText(reqPayload);
  } catch (err) {
    await db.insert(usageLogs).values({
      ownerId: owner?.id ?? null,
      environment: input.environment,
      channel: input.channel,
      provider: ai.name,
      model,
      status: 'error',
    });
    throw err;
  }

  const citations = retrieved.slice(0, 5).map((item) => ({
    type: item.type,
    title: item.title,
    source: item.source,
  }));

  const [savedAssistant] = await db
    .insert(messages)
    .values({
      conversationId: convId,
      role: 'assistant',
      content: result.text || 'I do not have enough verified context to answer that right now.',
      model,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      retrievedContextCount: retrieved.length,
      citations,
      deliveryStatus: 'sent',
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, convId));

  await db.insert(usageLogs).values({
    ownerId: owner?.id ?? null,
    environment: input.environment,
    channel: input.channel,
    provider: ai.name,
    model,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
    totalTokens: result.totalTokens,
    latencyMs: result.latencyMs,
    status: 'ok',
  });

  return {
    conversationId: convId,
    assistantMessageId: savedAssistant.id,
    reply: savedAssistant.content,
    model,
    citations,
    usage: {
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      latencyMs: result.latencyMs,
    },
  };
}
