// Invoices store with LocalStorage persistence, live custom events, and monthly KM calculations

export interface TripItem {
  id: number;
  enabled: boolean;
  date: string;
  dcNo: number | string;
  particulars: string;
  itemName: string;
  itemQuantity: string;
  driverId?: string;
  driverName?: string;
  driverRate?: number;
  route: string;
  startingKm: number;
  closingKm: number;
  rate: number;
  tollEnabled: boolean;
  tollAmount: number;
}

export interface BillData {
  id?: string;
  billNumber: number | string;
  date: string;
  vehicleNumber: string;
  branch?: string;                 // Branch / Place (e.g. 'Nilakottai')
  tdsPercentage?: number;          // Manual TDS deduction rate % (default 1)
  consigneePreset?: string;
  consigneeName?: string;
  consigneeAddress?: string;
  consigneeGst?: string;
  consigneeOverride?: boolean;
  activeTrip: number;
  visibleTrips: number;
  trips: TripItem[];
  keralaRtoEnabled: boolean;
  keralaRtoMultiplier: number;
  keralaRtoAmount: number;
  dieselAvgRate: number;
  rupeesInWordsMode: 'auto' | 'manual';
  rupeesInWordsText: string;
  status: 'paid' | 'unpaid';
  paymentReceivedDate?: string;
  receivedAmount?: number;
  receivedAmountMode?: 'same' | 'different';
  locked?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface VehicleMonthlyStat {
  monthKey: string;   // e.g. "2026-10"
  monthLabel: string; // e.g. "October 2026"
  totalKm: number;
  tripCount: number;
}

export const INVOICES_STORAGE_KEY = 'aus_transport_invoices_v1';
export const INVOICES_CHANGE_EVENT = 'aus_invoices_changed';

export const BRANCHES_STORAGE_KEY = 'aus_transport_invoice_branches_v1';
export const BRANCHES_CHANGE_EVENT = 'aus_branches_changed';
export const DEFAULT_BRANCHES: string[] = ['Nilakottai'];

export const INITIAL_BILLS: BillData[] = [];

/**
 * Returns saved branch / place names from localStorage (defaults to ['Nilakottai'])
 */
export function getStoredBranches(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_BRANCHES];
  try {
    const raw = localStorage.getItem(BRANCHES_STORAGE_KEY);
    if (raw === null) return [...DEFAULT_BRANCHES];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((p) => typeof p === 'string' && p.trim() !== '');
    }
  } catch (err) {
    console.error('Error reading branches from localStorage:', err);
  }
  return [...DEFAULT_BRANCHES];
}

const PARTICULARS_STORAGE_KEY = 'aus_transport_invoice_particulars_v1';
export const DEFAULT_PARTICULARS: string[] = ['CHICKS', 'EGGS', 'EGG SHELLS'];

export function getStoredParticulars(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_PARTICULARS];
  try {
    const raw = localStorage.getItem(PARTICULARS_STORAGE_KEY);
    if (raw === null) {
      saveStoredParticulars([...DEFAULT_PARTICULARS]);
      return [...DEFAULT_PARTICULARS];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(new Set(parsed.map((s) => String(s).trim()).filter(Boolean)));
    }
    return [...DEFAULT_PARTICULARS];
  } catch {
    return [...DEFAULT_PARTICULARS];
  }
}

export function saveStoredParticulars(items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = Array.from(new Set(items.map((s) => String(s).trim()).filter(Boolean)));
    localStorage.setItem(PARTICULARS_STORAGE_KEY, JSON.stringify(clean));
  } catch {}
}

export function addStoredParticular(item: string): string[] {
  const trimmed = item.trim();
  if (!trimmed) return getStoredParticulars();
  const current = getStoredParticulars();
  if (!current.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
    const updated = [...current, trimmed];
    saveStoredParticulars(updated);
    return updated;
  }
  return current;
}

export function editStoredParticular(oldItem: string, newItem: string): string[] {
  const cleanNew = newItem.trim();
  if (!cleanNew) return getStoredParticulars();
  const current = getStoredParticulars();
  const updated = current.map((i) => (i.toLowerCase() === oldItem.toLowerCase() ? cleanNew : i));
  saveStoredParticulars(updated);
  return updated;
}

export function deleteStoredParticular(item: string): string[] {
  const current = getStoredParticulars();
  const updated = current.filter((i) => i.toLowerCase() !== item.toLowerCase());
  saveStoredParticulars(updated);
  return updated;
}

/**
 * Saves branch / place names to localStorage and dispatches a live change event
 */
export function saveStoredBranches(branches: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(new Set(branches.map((b) => b.trim()).filter(Boolean)));
    localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(unique));
    window.dispatchEvent(new CustomEvent(BRANCHES_CHANGE_EVENT, { detail: unique }));
  } catch (err) {
    console.error('Error saving branches to localStorage:', err);
  }
}

/**
 * Returns the TDS deduction rate % for a bill (defaults to 1%)
 */
export function getBillTdsRate(bill?: BillData | null): number {
  if (!bill) return 1;
  if (bill.tdsPercentage !== undefined && bill.tdsPercentage !== null && !isNaN(Number(bill.tdsPercentage))) {
    return Number(bill.tdsPercentage);
  }
  return 1;
}

/**
 * Calculates gross total of an invoice bill (runningKm * rate + toll + Kerala RTO)
 */
export function calculateBillGrossTotal(bill: BillData): number {
  let total = 0;
  const visible = bill.visibleTrips ?? bill.trips?.length ?? 0;
  for (const trip of (bill.trips || []).slice(0, visible)) {
    if (trip.enabled !== false) {
      const runningKm = Math.max(0, (Number(trip.closingKm) || 0) - (Number(trip.startingKm) || 0));
      total += runningKm * (Number(trip.rate) || 0);
      if (trip.tollEnabled) {
        total += Number(trip.tollAmount) || 0;
      }
    }
  }
  if (bill.keralaRtoEnabled && (Number(bill.keralaRtoMultiplier) || 0) > 0) {
    total += (Number(bill.keralaRtoMultiplier) || 0) * (Number(bill.keralaRtoAmount) || 0);
  }
  return Math.round(total);
}

/**
 * Calculates gross total of an invoice bill EXCLUDING toll gate reimbursements.
 * Used for Profit & Loss revenue so reimbursed toll amounts are not counted as freight income.
 */
export function calculateBillGrossWithoutToll(bill: BillData): number {
  let total = 0;
  const visible = bill.visibleTrips ?? bill.trips?.length ?? 0;
  for (const trip of (bill.trips || []).slice(0, visible)) {
    if (trip.enabled !== false) {
      const runningKm = Math.max(0, (Number(trip.closingKm) || 0) - (Number(trip.startingKm) || 0));
      total += runningKm * (Number(trip.rate) || 0);
    }
  }
  if (bill.keralaRtoEnabled && (Number(bill.keralaRtoMultiplier) || 0) > 0) {
    total += (Number(bill.keralaRtoMultiplier) || 0) * (Number(bill.keralaRtoAmount) || 0);
  }
  return Math.round(total);
}

/**
 * Calculates Total Receivable Amount = (Total Gross Amount - TDS %)
 * Standard TDS rate is 1% unless overridden for that specific bill.
 */
export function calculateBillReceivable(bill: BillData): number {
  const gross = calculateBillGrossTotal(bill);
  const tdsRate = getBillTdsRate(bill);
  const receivable = gross * (1 - tdsRate / 100);
  return Math.round(receivable);
}

/**
 * Calculates Profit & Loss freight revenue for a bill (excluding toll reimbursements, after TDS %)
 */
export function calculateBillPnlReceivable(bill: BillData): number {
  const grossWithoutToll = calculateBillGrossWithoutToll(bill);
  const tdsRate = getBillTdsRate(bill);
  const receivable = grossWithoutToll * (1 - tdsRate / 100);
  return Math.round(receivable);
}


const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Parses a date string in DD-MM-YYYY, YYYY-MM-DD, or DD/MM/YYYY into monthKey and monthLabel.
 */
export function parseMonthFromDate(dateStr?: string): { key: string; label: string } | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const month = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    if (month >= 1 && month <= 12 && year >= 1900) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const label = `${MONTH_NAMES[month - 1]} ${year}`;
      return { key, label };
    }
  }

  // YYYY-MM-DD
  const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    if (month >= 1 && month <= 12 && year >= 1900) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const label = `${MONTH_NAMES[month - 1]} ${year}`;
      return { key, label };
    }
  }

  // Fallback to JS Date
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = parsed.getMonth() + 1;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const label = `${MONTH_NAMES[month - 1]} ${year}`;
    return { key, label };
  }

  return null;
}

/**
 * Returns stored bills from localStorage or initial bills.
 */
export function getStoredInvoices(): BillData[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(INVOICES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return [];
  } catch (err) {
    console.error('Error reading invoices from localStorage:', err);
    return [];
  }
}

/**
 * Persists bills to localStorage and fires a custom event for live updates.
 */
export function saveStoredInvoices(bills: BillData[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(bills));
    window.dispatchEvent(new CustomEvent(INVOICES_CHANGE_EVENT, { detail: bills }));
  } catch (err) {
    console.error('Error saving invoices to localStorage:', err);
  }
}

/**
 * Calculates monthly running kilometers for a given vehicle number across all bills.
 */
export function calculateVehicleMonthlyKm(vehicleNumber: string, bills: BillData[]): VehicleMonthlyStat[] {
  if (!vehicleNumber) return [];
  const cleanReg = vehicleNumber.trim().toUpperCase();

  const monthMap: Record<string, VehicleMonthlyStat> = {};

  for (const bill of bills) {
    const billReg = (bill.vehicleNumber || '').trim().toUpperCase();
    if (billReg !== cleanReg) continue;

    const visibleTrips = bill.visibleTrips ?? bill.trips?.length ?? 0;
    const trips = (bill.trips || []).slice(0, visibleTrips);

    for (const trip of trips) {
      if (trip.enabled === false) continue;
      const closing = Number(trip.closingKm) || 0;
      const starting = Number(trip.startingKm) || 0;
      const runningKm = Math.max(0, closing - starting);

      if (runningKm > 0) {
        const dateStr = trip.date || bill.date;
        const parsedMonth = parseMonthFromDate(dateStr);
        if (parsedMonth) {
          if (!monthMap[parsedMonth.key]) {
            monthMap[parsedMonth.key] = {
              monthKey: parsedMonth.key,
              monthLabel: parsedMonth.label,
              totalKm: 0,
              tripCount: 0,
            };
          }
          monthMap[parsedMonth.key].totalKm += runningKm;
          monthMap[parsedMonth.key].tripCount += 1;
        }
      }
    }
  }

  return Object.values(monthMap).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}
