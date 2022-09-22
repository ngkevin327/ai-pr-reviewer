import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS vector');

  await knex.schema.createTable('code_snippets', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('pull_request_id')
      .notNullable()
      .references('id')
      .inTable('pull_requests')
      .onDelete('CASCADE');
    table.string('file_path', 1024).notNullable();
    table.text('content').notNullable();
    table.integer('start_line').notNullable();
    table.integer('end_line').notNullable();
    table.string('content_hash', 64).notNullable();
    table.timestamps(true, true);

    table.index(['pull_request_id', 'file_path']);
    table.index('content_hash');
  });

  await knex.schema.createTable('snippet_embeddings', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('snippet_id')
      .notNullable()
      .references('id')
      .inTable('code_snippets')
      .onDelete('CASCADE');
    table.specificType('embedding', 'vector(1536)').notNullable();
    table.string('model', 64).notNullable();
    table.integer('dimension').notNullable().defaultTo(1536);
    table.string('content_hash', 64).notNullable();
    table.timestamps(true, true);

    table.unique(['snippet_id']);
    table.index('content_hash');
  });

  await knex.raw(`
    CREATE INDEX snippet_embeddings_cosine_idx
    ON snippet_embeddings
    USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('snippet_embeddings');
  await knex.schema.dropTableIfExists('code_snippets');
  await knex.raw('DROP EXTENSION IF EXISTS vector');
}
