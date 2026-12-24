process.env.TEST_DATABASE_URL ??=
  'postgresql://postgres:postgres@localhost:5432/nutrilink_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const databaseName = new URL(process.env.DATABASE_URL).pathname.slice(1);
const isTestDatabase =
  databaseName === 'test' || databaseName.endsWith('_test');
if (!isTestDatabase) {
  throw new Error(
    `Les tests ne peuvent pas cibler la base "${databaseName}". Définir TEST_DATABASE_URL vers une base nommée "test" ou se terminant par "_test".`,
  );
}

process.env.BETTER_AUTH_SECRET ??= '0123456789abcdef0123456789abcdef';
process.env.BETTER_AUTH_URL ??= 'http://localhost:3000';
process.env.APP_URL ??= 'http://localhost:5173';
