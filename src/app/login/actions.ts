"use server";

import { redirect } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabaseClient";

function getCredentials(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");

  if (typeof email !== "string" || !email.includes("@")) {
    throw new Error("有効なメールアドレスを入力してください。");
  }

  if (typeof password !== "string" || password.length < 8) {
    throw new Error("パスワードは8文字以上で入力してください。");
  }

  return { email: email.trim(), password };
}

function loginRedirect(message: string, type: "error" | "message" = "error") {
  redirect(`/login?${type}=${encodeURIComponent(message)}`);
}

function getSafeNext(formData: FormData) {
  const next = formData.get("next");

  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
    ? next
    : "/dashboard";
}

export async function login(formData: FormData) {
  let credentials: ReturnType<typeof getCredentials>;

  try {
    credentials = getCredentials(formData);
  } catch (error) {
    loginRedirect(error instanceof Error ? error.message : "入力を確認してください。");
  }

  const supabase = createSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword(credentials!);

  if (error) {
    loginRedirect(`ログインできませんでした: ${error.message}`);
  }

  redirect(getSafeNext(formData));
}

export async function signup(formData: FormData) {
  let credentials: ReturnType<typeof getCredentials>;

  try {
    credentials = getCredentials(formData);
  } catch (error) {
    loginRedirect(error instanceof Error ? error.message : "入力を確認してください。");
  }

  const supabase = createSupabaseClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const { data, error } = await supabase.auth.signUp({
    ...credentials!,
    options: siteUrl
      ? { emailRedirectTo: `${siteUrl.replace(/\/$/, "")}/auth/confirm` }
      : undefined
  });

  if (error) {
    loginRedirect(`アカウントを作成できませんでした: ${error.message}`);
  }

  if (data.session) {
    redirect(getSafeNext(formData));
  }

  loginRedirect(
    "確認メールを送信しました。メール内のリンクを開いてからログインしてください。",
    "message"
  );
}
