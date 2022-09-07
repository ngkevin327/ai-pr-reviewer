import { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  const [pr] = await knex('pull_requests')
    .insert({
      github_pr_id: 1001,
      github_repo_id: 500,
      repo_full_name: 'acme/example',
      pr_number: 42,
      title: 'Add user authentication module',
      head_sha: 'abc123def456789012345678901234567890abcd',
      base_sha: 'def456abc123789012345678901234567890def4',
      state: 'open',
    })
    .returning('*');

  await knex('reviews').insert({
    pull_request_id: pr.id,
    status: 'completed',
    model: 'gpt-3.5-turbo',
    findings_count: 3,
    tokens_used: 1842,
  });

  await knex('changed_files').insert([
    {
      pull_request_id: pr.id,
      file_path: 'src/auth/login.ts',
      status: 'modified',
      additions: 45,
      deletions: 12,
      language: 'typescript',
    },
    {
      pull_request_id: pr.id,
      file_path: 'src/auth/middleware.ts',
      status: 'added',
      additions: 78,
      deletions: 0,
      language: 'typescript',
    },
  ]);
}
