export type RequiredEnvKey =
  | "NEXT_PUBLIC_SUPABASE_URL"
  | "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY";

export class MissingEnvError extends Error {
  missingKeys: RequiredEnvKey[];

  constructor(missingKeys: RequiredEnvKey[]) {
    super(`Missing required environment variables: ${missingKeys.join(", ")}`);
    this.name = "MissingEnvError";
    this.missingKeys = missingKeys;
  }
}

export function getRequiredEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const missingKeys: RequiredEnvKey[] = [];

  if (!supabaseUrl) {
    missingKeys.push("NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!supabaseKey) {
    missingKeys.push(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY"
    );
  }

  if (missingKeys.length > 0) {
    throw new MissingEnvError(missingKeys);
  }

  return {
    supabaseUrl: supabaseUrl as string,
    supabaseKey: supabaseKey as string
  };
}

export function getOptionalEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return supabaseUrl && supabaseKey ? { supabaseUrl, supabaseKey } : null;
}
