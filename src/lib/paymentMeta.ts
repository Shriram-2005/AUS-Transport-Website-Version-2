import { createClient } from '@/lib/supabase/client';

export interface PaymentRecordMeta {
  status: 'paid' | 'unpaid';
  paymentDate: string;
  receivedAmount?: number;
  amountMode?: 'same' | 'different';
  updatedAt: string;
}

export async function fetchPaymentMetaMap(
  rowKey: string,
  localFallbackKey?: string
): Promise<Record<string, PaymentRecordMeta>> {
  let result: Record<string, PaymentRecordMeta> = {};

  if (typeof window !== 'undefined' && localFallbackKey) {
    try {
      const raw = localStorage.getItem(localFallbackKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') result = parsed;
      }
    } catch {
      // Ignore storage errors
    }
  }

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('trip_sheet_cell_values')
      .select('column_key, value')
      .eq('row_key', rowKey);

    if (!error && Array.isArray(data)) {
      const remoteMap: Record<string, PaymentRecordMeta> = {};
      data.forEach((row: { column_key: string; value: string }) => {
        try {
          const parsed = JSON.parse(row.value);
          if (parsed && typeof parsed === 'object') {
            remoteMap[row.column_key] = parsed;
          }
        } catch {
          // Ignore malformed entry
        }
      });
      result = remoteMap;
      if (typeof window !== 'undefined' && localFallbackKey) {
        try {
          localStorage.setItem(localFallbackKey, JSON.stringify(result));
        } catch {}
      }
    }
  } catch {
    // Fallback to localStorage cache
  }

  return result;
}

export async function savePaymentMetaItem(
  rowKey: string,
  columnKey: string,
  meta: PaymentRecordMeta | null,
  nextFullMap: Record<string, PaymentRecordMeta>,
  localFallbackKey?: string
): Promise<void> {
  if (typeof window !== 'undefined' && localFallbackKey) {
    try {
      localStorage.setItem(localFallbackKey, JSON.stringify(nextFullMap));
    } catch {}
  }

  try {
    const supabase = createClient();
    if (!meta || meta.status === 'unpaid') {
      await supabase
        .from('trip_sheet_cell_values')
        .delete()
        .eq('row_key', rowKey)
        .eq('column_key', columnKey);
    } else {
      await supabase.from('trip_sheet_cell_values').upsert(
        {
          row_key: rowKey,
          column_key: columnKey,
          value: JSON.stringify(meta),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'row_key,column_key' }
      );
    }
  } catch {
    // Ignore network errors
  }
}

