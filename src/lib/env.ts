import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  INGESTION_API_KEY: z.string().min(1),
  NVIDIA_API_KEY: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => issue.path.join("."))
      .filter(Boolean)
      .join(", ");

    throw new Error(`Missing or invalid environment variables: ${fields}`);
  }

  return result.data;
}
