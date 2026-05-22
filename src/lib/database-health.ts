type DatabaseProbe = {
  $queryRaw: <T = unknown>(query: TemplateStringsArray) => Promise<T>;
};

export async function checkDatabaseHealth(
  database: DatabaseProbe,
): Promise<boolean> {
  try {
    await database.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
