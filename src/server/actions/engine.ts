import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  actionLogs,
  actionRequests,
  memories,
  projects,
  tasks,
} from '../../db/schema.ts';
import { classifyActionPermission } from '../ai/context-guard.ts';
import { getAIProvider } from '../ai/gemini-provider.ts';

export async function logAuditEvent(params: {
  ownerId?: string | null;
  actionRequestId?: string | null;
  actorEmail: string;
  actorRole: string;
  environment: 'private' | 'public' | 'whatsapp_private' | 'whatsapp_public';
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: 'success' | 'denied' | 'error';
  details?: Record<string, unknown>;
}) {
  await db.insert(actionLogs).values({
    ownerId: params.ownerId ?? null,
    actionRequestId: params.actionRequestId ?? null,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    environment: params.environment,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? '',
    outcome: params.outcome,
    details: params.details ?? {},
  });
}

export async function createActionRequest(params: {
  ownerId: string;
  conversationId?: string | null;
  actionType: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  actorEmail: string;
}) {
  const permissionLevel = classifyActionPermission(params.actionType);
  const [created] = await db
    .insert(actionRequests)
    .values({
      ownerId: params.ownerId,
      conversationId: params.conversationId ?? null,
      actionType: params.actionType,
      permissionLevel,
      title: params.title,
      summary: params.summary,
      payload: params.payload,
      status: 'pending',
    })
    .returning();

  await logAuditEvent({
    ownerId: params.ownerId,
    actionRequestId: created.id,
    actorEmail: params.actorEmail,
    actorRole: 'owner',
    environment: 'private',
    action: `action_requested:${params.actionType}`,
    resourceType: 'action_requests',
    resourceId: created.id,
    outcome: 'success',
    details: { permissionLevel, title: params.title },
  });

  return created;
}

/**
 * Executes an action ONLY after explicit owner approval.
 * Never invoked directly from normal conversational turns.
 */
export async function decideActionRequest(params: {
  requestId: string;
  ownerId: string;
  actorEmail: string;
  decision: 'approve' | 'reject';
  decisionNote?: string;
}) {
  const [existing] = await db
    .select()
    .from(actionRequests)
    .where(eq(actionRequests.id, params.requestId))
    .limit(1);

  if (!existing || existing.ownerId !== params.ownerId) {
    throw new Error('Action request not found.');
  }
  if (existing.status !== 'pending') {
    throw new Error(`Action request has already been ${existing.status}.`);
  }

  const now = new Date();

  if (params.decision === 'reject') {
    const [updated] = await db
      .update(actionRequests)
      .set({
        status: 'rejected',
        decisionNote: params.decisionNote ?? 'Rejected by owner',
        decidedAt: now,
        updatedAt: now,
      })
      .where(eq(actionRequests.id, existing.id))
      .returning();

    await logAuditEvent({
      ownerId: params.ownerId,
      actionRequestId: existing.id,
      actorEmail: params.actorEmail,
      actorRole: 'owner',
      environment: 'private',
      action: `action_rejected:${existing.actionType}`,
      resourceType: 'action_requests',
      resourceId: existing.id,
      outcome: 'success',
      details: { decisionNote: params.decisionNote ?? '' },
    });

    return updated;
  }

  // Approved: execute supported internal action types cleanly and transparently
  let executionResult: Record<string, unknown> = {};
  let finalStatus: 'executed' | 'approved' | 'failed' = 'executed';

  try {
    const payload = existing.payload ?? {};
    if (existing.actionType === 'create_task') {
      const [createdTask] = await db
        .insert(tasks)
        .values({
          ownerId: params.ownerId,
          title: String(payload['title'] ?? existing.title),
          description: String(payload['description'] ?? existing.summary),
          priority:
            payload['priority'] === 'high' || payload['priority'] === 'low'
              ? payload['priority']
              : 'medium',
          status: 'todo',
          dueDate: payload['dueDate'] ? String(payload['dueDate']) : null,
          source: 'approved_action',
        })
        .returning();
      executionResult = { createdTaskId: createdTask.id, title: createdTask.title };
    } else if (existing.actionType === 'save_memory') {
      const content = String(payload['content'] ?? existing.summary);
      const layer =
        payload['layer'] === 'permanent' || payload['layer'] === 'working' || payload['layer'] === 'episodic'
          ? payload['layer']
          : 'episodic';
      const visibility = payload['visibility'] === 'public' ? 'public' : 'private';
      const embedding = await getAIProvider().embedText(content);
      const [createdMemory] = await db
        .insert(memories)
        .values({
          ownerId: params.ownerId,
          layer,
          visibility,
          content,
          source: `Approved action: ${existing.title}`,
          embedding: embedding ?? undefined,
        })
        .returning();
      executionResult = { createdMemoryId: createdMemory.id, layer, visibility };
    } else if (existing.actionType === 'update_project' && typeof payload['projectId'] === 'string') {
      const updates: Record<string, unknown> = { updatedAt: now };
      if (typeof payload['status'] === 'string') updates['status'] = payload['status'];
      if (typeof payload['description'] === 'string') updates['description'] = payload['description'];
      await db.update(projects).set(updates).where(eq(projects.id, payload['projectId']));
      executionResult = { updatedProjectId: payload['projectId'], applied: Object.keys(updates) };
    } else {
      // External integrations (Gmail/Calendar/WhatsApp outbound) stay recorded as approved drafts until connected.
      finalStatus = 'approved';
      executionResult = {
        mode: 'recorded_draft',
        note: 'Approved and logged. External delivery activates once the target integration credentials are configured.',
      };
    }

    const [updated] = await db
      .update(actionRequests)
      .set({
        status: finalStatus,
        decisionNote: params.decisionNote ?? 'Approved by owner',
        decidedAt: now,
        executedAt: finalStatus === 'executed' ? now : null,
        executionResult,
        updatedAt: now,
      })
      .where(eq(actionRequests.id, existing.id))
      .returning();

    await logAuditEvent({
      ownerId: params.ownerId,
      actionRequestId: existing.id,
      actorEmail: params.actorEmail,
      actorRole: 'owner',
      environment: 'private',
      action: `action_${finalStatus}:${existing.actionType}`,
      resourceType: 'action_requests',
      resourceId: existing.id,
      outcome: 'success',
      details: executionResult,
    });

    return updated;
  } catch (error) {
    const [failed] = await db
      .update(actionRequests)
      .set({
        status: 'failed',
        decisionNote: params.decisionNote ?? 'Approved, execution failed',
        decidedAt: now,
        executionResult: { error: error instanceof Error ? error.message : 'Execution failed' },
        updatedAt: now,
      })
      .where(eq(actionRequests.id, existing.id))
      .returning();

    await logAuditEvent({
      ownerId: params.ownerId,
      actionRequestId: existing.id,
      actorEmail: params.actorEmail,
      actorRole: 'owner',
      environment: 'private',
      action: `action_failed:${existing.actionType}`,
      resourceType: 'action_requests',
      resourceId: existing.id,
      outcome: 'error',
      details: { error: error instanceof Error ? error.message : 'Execution failed' },
    });

    return failed;
  }
}
