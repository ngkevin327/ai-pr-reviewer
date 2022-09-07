import type { Knex } from 'knex';
import 'dotenv/config';

const connection = {
  host: process.env.PGHOST ?? 'localhost',
  port: parseInt(process.env.PGPORT ?? '5432', 10),
  user: process.env.PGUSER ?? 'diffreview',
  password: process.env.PGPASSWORD ?? 'diffreview',
  database: process.env.PGDATABASE ?? 'diffreview',
};

const config: { [key: string]: Knex.Config } = {
  development: {
    client: 'postgresql',
    connection,
    migrations: {
      directory: './src/db/migrations',
      extension: 'ts',
    },
    seeds: {
      directory: './src/db/seeds',
    },
  },
  production: {
    client: 'postgresql',
    connection,
    pool: { min: 2, max: 10 },
    migrations: {
      directory: './dist/db/migrations',
      extension: 'js',
    },
  },
};

export default config;
