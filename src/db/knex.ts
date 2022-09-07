import knex, { Knex } from 'knex';
import knexConfig from '../../knexfile';

const environment = process.env.NODE_ENV ?? 'development';
const config = knexConfig[environment] ?? knexConfig.development;

let instance: Knex | null = null;

export function getDb(): Knex {
  if (!instance) {
    instance = knex(config);
  }
  return instance;
}

export async function closeDb(): Promise<void> {
  if (instance) {
    await instance.destroy();
    instance = null;
  }
}
