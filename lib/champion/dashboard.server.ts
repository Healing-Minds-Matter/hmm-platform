import 'server-only'
// Champion dashboard: how long each certification type lasts, for the line
// under its name in the Certifications table ("MHFA · 3 years").
//
// Read with the signed-in Champion's own client, so their access rules (RLS on
// certification_types, through the security_invoker view) decide what comes
// back: the same rows the table's type names already come from
// (loadCertSummary). Never the service key.

import { createClient } from '@/lib/supabase/server'
import { validityLabel, type ValidityUnit } from '@/lib/certification-types'
import { dataOf } from '@/lib/load-error'

export async function loadTypeValidity(typeIds: string[]): Promise<Map<string, string>> {
  if (!typeIds.length) return new Map()
  const supabase = await createClient()
  // A failed read throws (HMM-631).
  const data = dataOf(await supabase
    .from('certification_type_statuses')
    .select('id, validity_value, validity_unit')
    .in('id', typeIds), 'validity')
  return new Map((data ?? []).map(v => [v.id, validityLabel({ validity_value: v.validity_value, validity_unit: v.validity_unit as ValidityUnit | null })]))
}
