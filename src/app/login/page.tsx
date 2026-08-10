import { login, signup } from "@/app/login/actions";

type LoginPageProps = {
  searchParams: {
    error?: string;
    message?: string;
    next?: string;
  };
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <div className="mx-auto max-w-md py-10">
      <section className="rounded border border-ink/10 bg-white p-6 shadow-panel">
        <p className="text-sm font-semibold uppercase tracking-wide text-clay">
          Secure workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold text-ink">ログイン</h1>
        <p className="mt-3 text-sm leading-6 text-ink/65">
          物件、収支、融資、DD資料はアカウントごとに保護されます。
        </p>

        {searchParams.error ? (
          <p className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {searchParams.error}
          </p>
        ) : null}
        {searchParams.message ? (
          <p className="mt-4 rounded border border-moss/30 bg-moss/10 p-3 text-sm text-ink">
            {searchParams.message}
          </p>
        ) : null}

        <form className="mt-6 space-y-4">
          <input type="hidden" name="next" value={searchParams.next ?? "/dashboard"} />
          <label className="block text-sm font-semibold text-ink">
            メールアドレス
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              className="mt-2 w-full rounded border border-ink/20 px-3 py-2 font-normal"
            />
          </label>
          <label className="block text-sm font-semibold text-ink">
            パスワード
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              minLength={8}
              required
              className="mt-2 w-full rounded border border-ink/20 px-3 py-2 font-normal"
            />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              formAction={login}
              className="flex-1 rounded-lg border-2 border-black bg-yellow-400 px-4 py-2 text-sm font-semibold text-black shadow-sm transition hover:bg-yellow-300"
            >
              ログイン
            </button>
            <button
              formAction={signup}
              className="flex-1 rounded-lg border border-ink/20 bg-white px-4 py-2 text-sm font-semibold text-black transition hover:bg-paper"
            >
              初回登録
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
