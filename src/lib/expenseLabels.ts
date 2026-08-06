import type { GenericPropertyRow, GenericUnitRow } from "@/types/supabase";

export function getPropertyLabel(property: GenericPropertyRow) {
  const code = property.property_code;
  const name = property.property_name;

  return [code, name].filter(Boolean).join(" - ") || property.property_id;
}

export function getUnitLabel(unit: GenericUnitRow) {
  return unit.unit_name ?? unit.unit_id;
}
