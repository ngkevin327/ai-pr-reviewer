import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('reviews', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('pull_request_id')
      .notNullable()
      .references('id')
      .inTable('pull_requests')
      .onDelete('CASCADE');
    table.string('status', 32).notNullable().defaultTo('pending');
    table.string('model', 64).notNullable().defaultTo('gpt-3.5-turbo');
    table.integer('findings_count').defaultTo(0);
    table.integer('tokens_used').defaultTo(0);
    table.text('raw_response');
    table.text('error_message');
    table.timestamp('started_at');
    table.timestamp('completed_at');
    table.timestamps(true, true);

    table.index(['pull_request_id', 'status']);
    table.index('created_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('reviews');
}
