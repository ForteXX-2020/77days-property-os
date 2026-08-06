import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewDealDraftForm } from "@/components/deals/ReviewDealDraftForm";
import { DataError } from "@/components/data-error";
import { EnvError } from "@/components/env-error";
import { getDeal } from "@/lib/data";
import { MissingEnvError } from "@/lib/env";
import { getAiDraftFromExtractedJson } from "@/lib/sourceFileDraft";
import { getDealSourceFile } from "@/lib/sourceFiles";

export const dynamic = "force-dynamic";

type ReviewPageProps = {
  params: {
    dealId: string;
    sourceFileId: string;
  };
};

export default async function ReviewPage({ params }: ReviewPageProps) {
  try {
    const [deal, sourceFile] = await Promise.all([
      getDeal(params.dealId),
      getDealSourceFile(params.dealId, params.sourceFileId)
    ]);

    if (!deal || !sourceFile) {
      notFound();
    }

    const draft = getAiDraftFromExtractedJson(sourceFile.extracted_json);

    if (!draft) {
      return (
        <section className="rounded border border-yellow-300 bg-yellow-50 p-6">
          <Link
            href={`/deals/${params.dealId}/sources/${params.sourceFileId}`}
            className="text-sm font-semibold underline"
          >
            抽出結果へ戻る
          </Link>
          <h1 className="mt-3 text-2xl font-bold text-yellow-950">
            AI Draftがまだありません
          </h1>
          <p className="mt-2 text-sm text-yellow-900">
            先にファイルを処理し、Extract Draftを実行してください。
          </p>
        </section>
      );
    }

    return (
      <div className="space-y-6">
        <section className="rounded border border-ink/10 bg-white p-5 shadow-panel">
          <Link
            href={`/deals/${params.dealId}/sources/${params.sourceFileId}`}
            className="text-sm font-semibold underline-offset-4 hover:underline"
          >
            抽出結果へ戻る
          </Link>
          <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-clay">
            Human review required
          </p>
          <h1 className="mt-2 text-3xl font-bold text-ink">Review &amp; Apply</h1>
          <p className="mt-2 text-sm leading-6 text-ink/65">
            {deal.deal_name} / {sourceFile.file_name}
          </p>
        </section>
        <ReviewDealDraftForm
          dealId={params.dealId}
          sourceFileId={params.sourceFileId}
          draft={draft}
        />
      </div>
    );
  } catch (error) {
    if (error instanceof MissingEnvError) {
      return <EnvError error={error} />;
    }

    return (
      <DataError
        message={error instanceof Error ? error.message : "レビュー画面を読み込めませんでした。"}
      />
    );
  }
}
