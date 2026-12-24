import { cleanupTestDatabase } from '../test/db-cleanup';

async function main() {
  try {
    await cleanupTestDatabase();
    return 0;
  } catch {
    return 1;
  }
}

if (import.meta.main) {
  main().then((code) => {
    process.exit(code);
  });
}
