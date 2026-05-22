export type ApplicationHealth = {
  ok: boolean;
  services: {
    database: "ok" | "down";
  };
};

type HealthDependencies = {
  database: () => Promise<boolean>;
};

export async function checkApplicationHealth({
  database,
}: HealthDependencies): Promise<ApplicationHealth> {
  const databaseReachable = await database();

  return {
    ok: databaseReachable,
    services: {
      database: databaseReachable ? "ok" : "down",
    },
  };
}
