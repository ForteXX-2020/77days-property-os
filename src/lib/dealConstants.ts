export const PROPERTY_TYPE_OPTIONS = [
  "1棟マンション",
  "1棟アパート",
  "戸建賃貸",
  "倉庫",
  "駐車場",
  "区分マンション",
  "区分事務所",
  "1棟商業ビル",
  "賃貸併用住宅",
  "工場",
  "ホテル",
  "区分店舗",
  "土地"
] as const;

export const DEAL_STATUS_OPTIONS = [
  "sourced",
  "reviewing",
  "paused",
  "closed"
] as const;

export const FINAL_DECISION_OPTIONS = [
  "undecided",
  "pursue",
  "pass",
  "hold"
] as const;

export const DD_STAGE_OPTIONS = [
  "inquiry",
  "additional_documents",
  "application",
  "contracted",
  "settlement"
] as const;

export type DdStage = (typeof DD_STAGE_OPTIONS)[number];

export const DD_STAGE_LABELS: Record<DdStage, string> = {
  inquiry: "問い合わせ",
  additional_documents: "追加資料請求",
  application: "申し込み",
  contracted: "契約済",
  settlement: "決済"
};

export const MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS = [
  "note",
  "decision",
  "follow_up"
] as const;

export type ManualDealJournalEntryType =
  (typeof MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS)[number];

export const DEAL_JOURNAL_ENTRY_TYPE_LABELS: Record<string, string> = {
  consultation: "Consultation",
  analysis: "Analysis",
  decision: "Decision",
  note: "Note",
  milestone: "DD milestone",
  follow_up: "Follow-up",
  system: "System"
};

export const SOURCE_FILE_DOCUMENT_TYPE_OPTIONS = [
  "sales_sheet",
  "rent_roll",
  "income_statement",
  "registry",
  "photos",
  "repair_report",
  "other"
] as const;

export type SourceFileDocumentType =
  (typeof SOURCE_FILE_DOCUMENT_TYPE_OPTIONS)[number];

export const SOURCE_FILE_DOCUMENT_TYPE_LABELS: Record<
  SourceFileDocumentType,
  string
> = {
  sales_sheet: "販売図面",
  rent_roll: "レントロール",
  income_statement: "収支表",
  registry: "登記",
  photos: "写真",
  repair_report: "修繕報告",
  other: "その他"
};
