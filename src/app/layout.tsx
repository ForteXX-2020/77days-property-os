import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/auth/actions";
import { createSupabaseClient } from "@/lib/supabaseClient";
import "./globals.css";

export const metadata: Metadata = {
  title: "77Days Property OS",
  description: "Portfolio dashboard MVP"
};

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/property-summary", label: "Property Summary" },
  { href: "/bank-summary", label: "Bank Summary" },
  { href: "/expenses", label: "Expenses" },
  { href: "/monthly-pl", label: "Monthly PL" },
  { href: "/deals", label: "Deals" }
];

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  let userEmail: string | null = null;

  try {
    const supabase = createSupabaseClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    userEmail = user?.email ?? null;
  } catch {
    // Page-level environment errors remain responsible for setup guidance.
  }

  return (
    <html lang="ja">
      <body className="min-h-screen font-sans antialiased">
        <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-4 sm:px-6 lg:px-8">
          <header className="flex flex-col gap-4 border-b border-ink/10 py-4 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/dashboard" className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded bg-ink text-sm font-bold text-white">
                77
              </span>
              <div>
                <p className="text-lg font-semibold leading-none text-ink">
                  77Days Property OS
                </p>
                <p className="mt-1 text-sm text-ink/60">Portfolio MVP</p>
              </div>
            </Link>
            {userEmail ? (
              <div className="flex flex-col gap-2 sm:items-end">
                <nav className="flex flex-wrap gap-2">
                  {navItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="rounded border border-ink/10 bg-white px-3 py-2 text-sm font-medium text-black shadow-sm transition hover:border-moss/40 hover:text-ink"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <form action={logout}>
                    <button className="rounded border border-ink/10 bg-white px-3 py-2 text-sm font-medium text-black shadow-sm transition hover:border-red-300 hover:text-red-700">
                      ログアウト
                    </button>
                  </form>
                </nav>
                <p className="text-xs text-ink/50">{userEmail}</p>
              </div>
            ) : null}
          </header>
          <main className="flex-1 py-6 sm:py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
