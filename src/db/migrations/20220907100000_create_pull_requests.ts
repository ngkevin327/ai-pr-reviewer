import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('pull_requests', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.bigInteger('github_pr_id').notNullable();
    table.bigInteger('github_repo_id').notNullable();
    table.string('repo_full_name', 255).notNullable();
    table.integer('pr_number').notNullable();
    table.string('title', 512).notNullable();
    table.string('head_sha', 40).notNullable();
    table.string('base_sha', 40).notNullable();
    table.string('state', 32).notNullable().defaultTo('open');
    table.text('raw_diff');
    table.timestamps(true, true);

    table.unique(['github_repo_id', 'pr_number']);
    table.index(['repo_full_name', 'state']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('pull_requests');
}
