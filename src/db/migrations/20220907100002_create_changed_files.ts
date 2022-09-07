import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('changed_files', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('pull_request_id')
      .notNullable()
      .references('id')
      .inTable('pull_requests')
      .onDelete('CASCADE');
    table.string('file_path', 1024).notNullable();
    table.string('status', 16).notNullable();
    table.integer('additions').defaultTo(0);
    table.integer('deletions').defaultTo(0);
    table.text('patch');
    table.string('language', 64);
    table.timestamps(true, true);

    table.index(['pull_request_id', 'file_path']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('changed_files');
}
