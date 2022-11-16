import { Router, Request, Response } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  GitHubWebhookPayload,
  PullRequestReviewJob,
  PullRequestEventAction,
} from './types';
import { ReviewCache } from '../cache/review-cache';

const PR_ACTIONS: PullRequestEventAction[] = [
  'opened',
  'synchronize',
  'reopened',
  'ready_for_review',
];

export type ReviewJobHandler = (job: PullRequestReviewJob) => Promise<void>;

export function verifyGitHubSignature(
  payload: string,
  signature: string | undefined,
  secret: string
): boolean {
  if (!signature?.startsWith('sha256=')) return false;

  const expected = createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  const received = signature.slice(7);

  try {
    return timingSafeEqual(
      Buffer.from(expected, 'hex'),
      Buffer.from(received, 'hex')
    );
  } catch {
    return false;
  }
}

function extractReviewJob(
  payload: GitHubWebhookPayload
): PullRequestReviewJob | null {
  const pr = payload.pull_request;
  const repo = payload.repository;
  const installation = payload.installation;

  if (!pr || !repo || !installation) return null;
  if (!PR_ACTIONS.includes(payload.action as PullRequestEventAction)) {
    return null;
  }

  return {
    installationId: installation.id,
    repoFullName: repo.full_name,
    repoId: repo.id,
    prNumber: pr.number,
    prId: pr.id,
    title: pr.title,
    headSha: pr.head.sha,
    baseSha: pr.base.sha,
    action: payload.action,
  };
}

export function createGitHubWebhookRouter(
  onReviewJob: ReviewJobHandler
): Router {
  const router = Router();
  const secret = process.env.GITHUB_WEBHOOK_SECRET ?? '';

  router.post(
    '/github',
    async (req: Request, res: Response): Promise<void> => {
      const event = req.headers['x-github-event'] as string | undefined;
      const signature = req.headers['x-hub-signature-256'] as string | undefined;
      const rawBody = JSON.stringify(req.body);

      if (secret && !verifyGitHubSignature(rawBody, signature, secret)) {
        res.status(401).json({ error: 'Invalid signature' });
        return;
      }

      if (event === 'ping') {
        res.json({ ok: true, message: 'pong' });
        return;
      }

      if (event !== 'pull_request') {
        res.status(200).json({ ignored: true, event });
        return;
      }

      const payload = req.body as GitHubWebhookPayload;
      const job = extractReviewJob(payload);

      if (!job) {
        res.status(200).json({ ignored: true, action: payload.action });
        return;
      }

      try {
        if (payload.action === 'synchronize') {
          const cache = new ReviewCache();
          await cache.invalidatePrReviewCache(job.repoId, job.prNumber);
        }
        await onReviewJob(job);
        res.status(202).json({ accepted: true, pr: job.prNumber });
      } catch (err) {
        console.error('Failed to enqueue review job:', err);
        res.status(500).json({ error: 'Failed to process webhook' });
      }
    }
  );

  return router;
}
