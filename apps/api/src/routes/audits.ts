import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { activity, auditFindings, auditRuns, instances, projects } from '@infra-builder/db';
import type { AuditFinding, AuditSummary, SystemFact } from '@infra-builder/core';
import type { AppContext } from '../context';
import type { Router } from '../router';
import { HttpError, json, notFound } from '../http';
import { loadGraph, parseBody, parseJson, snapshot } from './projects';
import { collectInstanceFacts } from './system-info';
import type { ExecFn } from '../services/runner';

const runAuditSchema = z.object({ instanceId: z.string().min(1).optional() });

type AuditRunRow = typeof auditRuns.$inferSelect;

export function registerAuditRoutes(router: Router, ctx: AppContext, exec?: ExecFn) {
  router.post('/api/projects/:id/audits', async (request, params) => {
    const project = ctx.db.select().from(projects).where(eq(projects.id, params.id!)).get();
    if (!project) return notFound(`Project "${params.id}" was not found.`);
    const input = await parseBody(runAuditSchema, request);

    let facts: SystemFact[] = [];
    let instanceId: string | null = null;
    if (input.instanceId) {
      const instance = ctx.db.select().from(instances).where(eq(instances.id, input.instanceId)).get();
      if (!instance) return notFound(`Instance "${input.instanceId}" was not found.`);
      if (instance.projectId !== project.id) {
        throw new HttpError(400, 'validation.invalid', 'The instance does not belong to this project.');
      }
      const collected = await collectInstanceFacts(ctx, input.instanceId, exec);
      facts = collected.facts;
      instanceId = input.instanceId;
    }

    const report = ctx.registry.audit(snapshot(project), loadGraph(ctx, project.id), facts);
    const id = `run_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    ctx.db
      .insert(auditRuns)
      .values({
        id,
        projectId: project.id,
        instanceId,
        status: 'completed',
        score: report.score,
        summaryJson: JSON.stringify(report.summary),
        factsJson: JSON.stringify(facts),
        createdAt: now,
        completedAt: new Date(),
      })
      .run();

    if (report.findings.length > 0) {
      ctx.db
        .insert(auditFindings)
        .values(
          report.findings.map((finding) => ({
            id: `finding_${crypto.randomUUID().slice(0, 10)}`,
            runId: id,
            ruleId: finding.ruleId,
            severity: finding.severity,
            category: finding.category,
            title: finding.title,
            detail: finding.detail,
            remediation: finding.remediation ?? null,
            nodeId: finding.nodeId ?? null,
            resource: finding.resource ?? null,
            evidenceJson: JSON.stringify(finding.evidence ?? null),
          })),
        )
        .run();
    }

    ctx.db
      .insert(activity)
      .values({
        id: `act_${crypto.randomUUID().slice(0, 10)}`,
        instanceId,
        projectId: project.id,
        level: report.summary.critical > 0 || report.summary.high > 0 ? 'warn' : 'info',
        source: 'audit',
        message: `Audit completed with score ${report.score}/100 (${report.summary.total} findings).`,
        metadataJson: JSON.stringify({ runId: id }),
        createdAt: now,
      })
      .run();

    return json(loadAudit(ctx, id)!, { status: 201 });
  });

  router.get('/api/projects/:id/audits', (_request, params) => {
    const rows = ctx.db
      .select()
      .from(auditRuns)
      .where(eq(auditRuns.projectId, params.id!))
      .orderBy(desc(auditRuns.createdAt))
      .limit(25)
      .all();
    return json({ audits: rows.map((row) => auditDto(ctx, row)) });
  });

  router.get('/api/audits/:id', (_request, params) => {
    const run = loadAudit(ctx, params.id!);
    if (!run) return notFound('Audit run not found.');
    return json(run);
  });
}

function loadAudit(ctx: AppContext, id: string) {
  const row = ctx.db.select().from(auditRuns).where(eq(auditRuns.id, id)).get();
  if (!row) return null;
  return auditDto(ctx, row);
}

function auditDto(ctx: AppContext, row: AuditRunRow) {
  const findings = ctx.db
    .select()
    .from(auditFindings)
    .where(eq(auditFindings.runId, row.id))
    .all()
    .map((finding) => ({
      ruleId: finding.ruleId,
      title: finding.title,
      detail: finding.detail,
      severity: finding.severity as AuditFinding['severity'],
      category: finding.category as AuditFinding['category'],
      remediation: finding.remediation ?? undefined,
      nodeId: finding.nodeId ?? undefined,
      resource: finding.resource ?? undefined,
      evidence: parseJson<SystemFact['value']>(finding.evidenceJson, null),
    })) as AuditFinding[];

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.ruleId.localeCompare(b.ruleId));

  return {
    id: row.id,
    projectId: row.projectId,
    instanceId: row.instanceId,
    status: row.status,
    score: row.score,
    summary: parseJson<AuditSummary>(row.summaryJson, {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
      total: 0,
    }),
    findings,
    facts: parseJson<SystemFact[]>(row.factsJson, []),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
