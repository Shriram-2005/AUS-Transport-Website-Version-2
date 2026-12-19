'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { LoadingSpinner } from './LoadingSpinner';
import { getDictionary } from '@/i18n/dictionaries';
import {
  Plus,
  Printer,
  Save,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Trash2,
  FileText,
  Truck,
  CheckCircle2,
  Loader2,
  MoreVertical,
  Pencil,
  Eye,
  Copy,
  Lock,
  Unlock,
  X,
  MapPin,
  Fuel,
  Badge,
  LayoutGrid,
  Table as TableIcon,
  Search,
  Filter,
  Check,
  GripVertical,
  ChevronsLeftRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  AlertTriangle,
  ChevronDown,
  RotateCcw,
  User,
  ArrowRightLeft,
  FilePlus,
  Percent,
  Calendar,
  ArrowUpDown,
  CreditCard,
  Receipt,
  Clock,
  TrendingUp,
  Download,
} from 'lucide-react';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { toPng, toJpeg } from 'html-to-image';
import { CustomDatePicker } from './CustomDatePicker';
import { EditableSelectDropdown } from './EditableSelectDropdown';
import { StyledSelectDropdown } from './StyledSelectDropdown';
import { KpiDashboardBar } from './KpiDashboardBar';
import { KpiCardDefinition } from '@/lib/kpiManager';
import { getStoredVehicles, saveStoredVehicles, updateVehicleKmFromBill, VEHICLES_CHANGE_EVENT, Vehicle } from '@/lib/vehicles';
import { getStoredDrivers, saveStoredDrivers, DRIVERS_CHANGE_EVENT, Driver } from '@/lib/drivers';
import { parseDateToTimestamp } from '@/lib/profitAndLoss';
import {
  initializeIndianPlaces,
  searchIndianPlaces,
  addCustomIndianPlace,
  editCustomIndianPlace,
  deleteCustomIndianPlace,
  IndianPlace,
} from '@/lib/indianPlaces';
import {
  getStoredInvoices,
  saveStoredInvoices,
  INVOICES_CHANGE_EVENT,
  getStoredBranches,
  saveStoredBranches,
  BRANCHES_CHANGE_EVENT,
  getStoredParticulars,
  addStoredParticular,
  editStoredParticular,
  deleteStoredParticular,
  getBillTdsRate,
  calculateBillReceivable,
  calculateBillGrossTotal,
  parseMonthFromDate,
} from '@/lib/invoices';
import {
  TRIGGER_MANUAL_SAVE_EVENT,
  REFRESH_MODULE_EVENT,
  notifySaveStatus
} from '@/lib/headerEvents';

// ============================================================================
// DATA MODEL (Direct from reference-repo/assets/js/invoice.js)
// ============================================================================

export interface ConsigneePresetItem {
  id: string;
  label: string;
  name: string;
  address: string;
  gst: string;
}

const CONSIGNEE_PRESETS_STORAGE_KEY = 'aus_consignee_presets';

export const CONSIGNEE_PRESETS: ConsigneePresetItem[] = [
  {
    id: 'broiler_branch',
    label: 'Broiler Branch - Nilakkottai (Standard)',
    name: 'VENKATESHWARA HATCHERIES PVT LTD.',
    address: 'BROILER BRANCH, TN, KA, AP & KL',
    gst: '33AAACV7247H1ZB (Nilakkottai)',
  },
  {
    id: 'breeding_farm',
    label: 'Breeding Farm - Dindigul',
    name: 'VENKATESHWARA HATCHERIES PVT LTD.',
    address: 'BREEDING FARM, DINDUGUL DT. TN.',
    gst: '33AAACV7247H1ZB',
  },
  {
    id: 'feed_mill',
    label: 'Feed Mill Division - Palladam',
    name: 'VENKATESHWARA HATCHERIES PVT LTD.',
    address: 'FEED MILL DIVISION, PALLADAM, TIRUPPUR DT.',
    gst: '33AAACV7247H1ZB',
  },
  {
    id: 'commercial_div',
    label: 'Commercial Division - Hosur',
    name: 'VENKATESHWARA HATCHERIES PVT LTD.',
    address: 'COMMERCIAL DIVISION, HOSUR, KRISHNAGIRI DT.',
    gst: '33AAACV7247H1ZB',
  },
  {
    id: 'custom',
    label: 'Manual Override / Custom Details',
    name: '',
    address: '',
    gst: '',
  },
];

export const PARTICULARS_OPTIONS = [
  'CHICKS',
  'EGGS',
  'EGG SHELLS',
  'OTHER',
];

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
  manualRateEnabled?: boolean;
  tollEnabled: boolean;
  tollAmount: number;
}

export interface BillData {
  id?: string;
  billNumber: number | string;
  date: string;
  vehicleNumber: string;
  branch?: string;
  tdsPercentage?: number;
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

// Convert numbers to words (identical to reference numberToWords)
function numberToWords(num: number): string {
  if (num === 0) return 'Zero';

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

  function convertBelow1000(n: number): string {
    if (n === 0) return '';
    else if (n < 10) return ones[n];
    else if (n < 20) return teens[n - 10];
    else if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
    else return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + convertBelow1000(n % 100) : '');
  }

  let result = '';
  let scaleIndex = 0;

  while (num > 0) {
    if (num % 1000 !== 0) {
      result = convertBelow1000(num % 1000) + (scales[scaleIndex] ? ' ' + scales[scaleIndex] : '') + (result ? ' ' + result : '');
    }
    num = Math.floor(num / 1000);
    scaleIndex++;
  }

  return result.trim() + ' Only.';
}

function formatDateToDDMMYYYY(dateStr?: string | Date): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

function formatDateForInput(ddmmyyyyStr?: string): string {
  if (!ddmmyyyyStr) return '';
  const parts = ddmmyyyyStr.split('-');
  if (parts.length !== 3) return ddmmyyyyStr;
  const day = parts[0];
  const month = parts[1];
  const year = parts[2];
  return `${year}-${month}-${day}`;
}

const createEmptyBill = (): BillData => ({
  billNumber: '',
  date: formatDateToDDMMYYYY(new Date()),
  vehicleNumber: '',
  consigneePreset: 'broiler_branch',
  consigneeName: 'VENKATESHWARA HATCHERIES PVT LTD.',
  consigneeAddress: 'BROILER BRANCH, TN, KA, AP & KL',
  consigneeGst: '33AAACV7247H1ZB (Nilakkottai)',
  consigneeOverride: false,
  activeTrip: 1,
  visibleTrips: 1,
  trips: [
    { id: 1, enabled: true, date: formatDateToDDMMYYYY(new Date()), dcNo: '', particulars: '', itemName: 'CHICKS', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 21.32, tollEnabled: false, tollAmount: 0 },
    { id: 2, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 21.32, tollEnabled: false, tollAmount: 0 },
    { id: 3, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 21.32, tollEnabled: false, tollAmount: 0 },
    { id: 4, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 21.32, tollEnabled: false, tollAmount: 0 },
    { id: 5, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 21.32, tollEnabled: false, tollAmount: 0 },
    { id: 6, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 21.32, tollEnabled: false, tollAmount: 0 },
  ],
  keralaRtoEnabled: false,
  keralaRtoMultiplier: 0,
  keralaRtoAmount: 0,
  dieselAvgRate: 0,
  rupeesInWordsMode: 'auto',
  rupeesInWordsText: '',
  status: 'unpaid',
  locked: false,
  updatedAt: new Date().toISOString(),
});

export function InvoiceManager() {
  const [view, setView] = useState<'dashboard' | 'editor'>('dashboard');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [bills, setBills] = useState<BillData[]>(() => {
    let initial: BillData[] = [];
    if (typeof window !== 'undefined') {
      initial = getStoredInvoices();
    }
    return [...initial].sort((a, b) => {
      const numA = parseInt(String(a.billNumber).replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.billNumber).replace(/\D/g, ''), 10) || 0;
      return numB - numA;
    });
  });
  const [currentBill, setCurrentBill] = useState<BillData>(() => {
    if (typeof window !== 'undefined') {
      const stored = getStoredInvoices();
      if (stored.length > 0) return stored[0];
    }
    return createEmptyBill();
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveIndicator, setSaveIndicator] = useState<'saved' | 'saving' | null>(null);
  const [fabOpen, setFabOpen] = useState(false);

  // Bulk Bill Selection & Single PDF / Multi-ZIP Download states
  const [isSelectExportMode, setIsSelectExportMode] = useState<boolean>(false);
  const [pdfQuality, setPdfQuality] = useState<'recommended' | 'highest'>('recommended');
  const [selectedBillNumbers, setSelectedBillNumbers] = useState<string[]>([]);
  const [bulkSelectFromDate, setBulkSelectFromDate] = useState<string>('');
  const [bulkSelectToDate, setBulkSelectToDate] = useState<string>('');
  const [showBulkDatePicker, setShowBulkDatePicker] = useState<boolean>(false);
  const [bulkExportBill, setBulkExportBill] = useState<BillData | null>(null);
  const [isBulkExporting, setIsBulkExporting] = useState<boolean>(false);
  const [bulkExportProgress, setBulkExportProgress] = useState<{ current: number; total: number } | null>(null);
  const bulkExportRef = useRef<HTMLDivElement>(null);

  // Refs for seamless background auto-save and dirty-state tracking without typing interruption
  const currentBillRef = useRef<BillData>(currentBill);
  const isDirtyRef = useRef<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const isInitialLoadRef = useRef<boolean>(true);

  // Sync currentBill to ref and mark unsaved when user makes edits
  useEffect(() => {
    currentBillRef.current = currentBill;
    if (isInitialLoadRef.current) {
      isInitialLoadRef.current = false;
      notifySaveStatus('saved');
      return;
    }
    isDirtyRef.current = true;
    notifySaveStatus('unsaved');
  }, [currentBill]);

  // Open editor and push state to browser history
  const openEditor = useCallback((billToOpen?: BillData) => {
    if (billToOpen) {
      isInitialLoadRef.current = true;
      isDirtyRef.current = false;
      setCurrentBill(billToOpen);
      currentBillRef.current = billToOpen;
      const baseRate =
        billToOpen.trips?.find((t) => !t.manualRateEnabled)?.rate ??
        billToOpen.trips?.[0]?.rate ??
        savedDefaultRate;
      setGlobalRateInput(String(baseRate));
      notifySaveStatus('saved');
    } else {
      setGlobalRateInput(String(savedDefaultRate));
    }
    setIsSection1Open(false);
    setIsSection2Open(false);
    setIsSection3Open(false);
    setView('editor');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'editor');
      if (billToOpen?.billNumber) url.searchParams.set('bill', String(billToOpen.billNumber));
      window.history.pushState(
        { subView: 'editor', bill: billToOpen?.billNumber },
        '',
        url.toString()
      );
    }
  }, []);

  // Close editor and push dashboard state
  const closeEditor = useCallback(() => {
    setView('dashboard');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.searchParams.delete('bill');
      window.history.pushState({ subView: 'dashboard' }, '', url.toString());
    }
  }, []);

  // Handle browser Back / Forward (popstate) between bills list and editor
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'editor') {
        setView('editor');
      }
    }

    const handlePopState = (e: PopStateEvent) => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const subView = e.state?.subView || params.get('view');
        if (subView === 'editor') {
          setView('editor');
        } else {
          setView('dashboard');
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Vehicles state synced with Vehicles module
  const [availableVehicles, setAvailableVehicles] = useState<Vehicle[]>([]);
  const [availableDrivers, setAvailableDrivers] = useState<Driver[]>([]);
  const [tripToDelete, setTripToDelete] = useState<number | null>(null);

  // Trip actions: dynamic floating 3-dots menu & move trip states
  interface TripMenuPosition {
    top: number;
    left: number;
    openUpward: boolean;
    tripIndex: number;
    trip: TripItem;
  }
  const [activeTripMenu, setActiveTripMenu] = useState<TripMenuPosition | null>(null);

  // Auto-dismiss floating trip menu on window resize or container scroll
  useEffect(() => {
    if (!activeTripMenu) return;
    const handleDismiss = () => setActiveTripMenu(null);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [activeTripMenu]);
  const [tripToMove, setTripToMove] = useState<{ tripIndex: number; trip: TripItem } | null>(null);
  const [tripToMoveToNew, setTripToMoveToNew] = useState<{ tripIndex: number; trip: TripItem } | null>(null);
  const [targetBillNumber, setTargetBillNumber] = useState<string>('');
  const [targetSlotMode, setTargetSlotMode] = useState<'append' | 'replace'>('append');
  const [targetReplaceSlot, setTargetReplaceSlot] = useState<number>(1);
  const [targetSearchQuery, setTargetSearchQuery] = useState<string>('');
  const [switchAfterMove, setSwitchAfterMove] = useState<boolean>(true);
  const [moveSubmitting, setMoveSubmitting] = useState<boolean>(false);
  const [moveFeedbackToast, setMoveFeedbackToast] = useState<{ message: string; billNumber?: string } | null>(null);

  // New Invoice from Trip state
  const [newBillNumberInput, setNewBillNumberInput] = useState<string>('');
  const [newBillDateInput, setNewBillDateInput] = useState<string>('');
  const [newBillVehicleInput, setNewBillVehicleInput] = useState<string>('');
  const [newBillConsigneePreset, setNewBillConsigneePreset] = useState<string>('broiler_branch');
  const [newBillError, setNewBillError] = useState<string>('');

  // Dynamic Consignee TO Templates (persisted in localStorage, editable & full-text dropdown)
  const [consigneePresets, setConsigneePresets] = useState<ConsigneePresetItem[]>(() =>
    CONSIGNEE_PRESETS.filter((p) => p.id !== 'custom')
  );
  const [consigneeDropdownOpen, setConsigneeDropdownOpen] = useState(false);
  const consigneeDropdownRef = useRef<HTMLDivElement>(null);
  const [editingConsigneePresetId, setEditingConsigneePresetId] = useState<string | null>(null);
  const [editPresetDraft, setEditPresetDraft] = useState<ConsigneePresetItem>({
    id: '',
    label: '',
    name: '',
    address: '',
    gst: '',
  });
  const [isAddingConsigneePreset, setIsAddingConsigneePreset] = useState(false);
  const [newPresetDraft, setNewPresetDraft] = useState({ label: '', name: '', address: '', gst: '' });

  // Collapsible data entry sections & global bill rate
  const [isSection1Open, setIsSection1Open] = useState(false);
  const [isSection2Open, setIsSection2Open] = useState(false);
  const [isSection3Open, setIsSection3Open] = useState(false);
  const [savedDefaultRate, setSavedDefaultRate] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem('aus_default_global_trip_rate_v1');
      const parsed = raw ? parseFloat(raw) : NaN;
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    return 20.27;
  });
  const [globalRateInput, setGlobalRateInput] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem('aus_default_global_trip_rate_v1');
      const parsed = raw ? parseFloat(raw) : NaN;
      if (Number.isFinite(parsed) && parsed >= 0) return String(parsed);
    }
    return '20.27';
  });
  const [defaultRateSavedFeedback, setDefaultRateSavedFeedback] = useState(false);
  const [confirmUpcomingRateOpen, setConfirmUpcomingRateOpen] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('trip_sheet_cell_values')
          .select('value')
          .eq('row_key', '__invoice_settings__')
          .eq('column_key', 'default_global_rate')
          .maybeSingle();
        if (!active || error || !data?.value) return;
        const parsed = parseFloat(data.value);
        if (Number.isFinite(parsed) && parsed >= 0) {
          setSavedDefaultRate(parsed);
          if (typeof window !== 'undefined') {
            localStorage.setItem('aus_default_global_trip_rate_v1', String(parsed));
          }
        }
      } catch {
        // Fallback to localStorage value
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveDefaultGlobalRate = useCallback(async () => {
    const parsed = parseFloat(globalRateInput);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setSavedDefaultRate(parsed);
    if (typeof window !== 'undefined') {
      localStorage.setItem('aus_default_global_trip_rate_v1', String(parsed));
    }
    setCurrentBill((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => ({
        ...t,
        rate: parsed,
        manualRateEnabled: false,
      })),
    }));
    setDefaultRateSavedFeedback(true);
    setTimeout(() => setDefaultRateSavedFeedback(false), 2000);
    try {
      const supabase = createClient();
      await supabase
        .from('trip_sheet_cell_values')
        .upsert(
          [
            {
              row_key: '__invoice_settings__',
              column_key: 'default_global_rate',
              value: String(parsed),
              updated_at: new Date().toISOString(),
            },
          ],
          { onConflict: 'row_key,column_key' }
        );
    } catch {
      // Ignore remote sync errors; localStorage cache preserved
    }
  }, [globalRateInput]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let localParsed: ConsigneePresetItem[] | null = null;
    try {
      const saved = localStorage.getItem(CONSIGNEE_PRESETS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localParsed = parsed;
          setConsigneePresets(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Load Consignee TO Templates from Supabase (persisted across devices)
    (async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('trip_sheet_cell_values')
          .select('value')
          .eq('row_key', '__consignee_presets__')
          .eq('column_key', 'list')
          .maybeSingle();

        if (!error && data?.value) {
          const parsed = JSON.parse(data.value);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setConsigneePresets(parsed);
            try {
              localStorage.setItem(CONSIGNEE_PRESETS_STORAGE_KEY, JSON.stringify(parsed));
            } catch {}
          }
        } else if (!error && localParsed && localParsed.length > 0) {
          await supabase.from('trip_sheet_cell_values').upsert(
            {
              row_key: '__consignee_presets__',
              column_key: 'list',
              value: JSON.stringify(localParsed),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'row_key,column_key' }
          );
        }
      } catch {
        // Fallback to local cache if offline
      }
    })();
  }, []);

  useEffect(() => {
    if (!consigneeDropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (consigneeDropdownRef.current && !consigneeDropdownRef.current.contains(e.target as Node)) {
        setConsigneeDropdownOpen(false);
        setEditingConsigneePresetId(null);
        setIsAddingConsigneePreset(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [consigneeDropdownOpen]);

  const persistConsigneePresets = (next: ConsigneePresetItem[]) => {
    setConsigneePresets(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CONSIGNEE_PRESETS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
    // Sync Consignee TO Templates to Supabase
    void (async () => {
      try {
        const supabase = createClient();
        await supabase.from('trip_sheet_cell_values').upsert(
          {
            row_key: '__consignee_presets__',
            column_key: 'list',
            value: JSON.stringify(next),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'row_key,column_key' }
        );
      } catch {
        // Ignore network errors
      }
    })();
  };

  const handleCreateConsigneeTemplate = (draft: { label: string; name: string; address: string; gst: string }) => {
    const cleanName = draft.name.trim().toUpperCase();
    const cleanAddr = draft.address.trim().toUpperCase();
    const cleanGst = draft.gst.trim();
    const cleanLabel = draft.label.trim() || cleanName || 'Custom Template';
    if (!cleanName && !cleanAddr) return;

    const newItem: ConsigneePresetItem = {
      id: `tpl_${Date.now()}`,
      label: cleanLabel,
      name: cleanName,
      address: cleanAddr,
      gst: cleanGst,
    };
    const next = [...consigneePresets, newItem];
    persistConsigneePresets(next);
    setCurrentBill((prev) => ({
      ...prev,
      consigneePreset: newItem.id,
      consigneeName: newItem.name,
      consigneeAddress: newItem.address,
      consigneeGst: newItem.gst,
      consigneeOverride: false,
    }));
    setIsAddingConsigneePreset(false);
    setNewPresetDraft({ label: '', name: '', address: '', gst: '' });
    setConsigneeDropdownOpen(false);
  };

  const handleSaveEditedConsigneeTemplate = () => {
    if (!editingConsigneePresetId) return;
    const updatedItem: ConsigneePresetItem = {
      id: editingConsigneePresetId,
      label: editPresetDraft.label.trim() || editPresetDraft.name.trim() || 'Template',
      name: editPresetDraft.name.trim().toUpperCase(),
      address: editPresetDraft.address.trim().toUpperCase(),
      gst: editPresetDraft.gst.trim(),
    };
    const next = consigneePresets.map((p) => (p.id === editingConsigneePresetId ? updatedItem : p));
    persistConsigneePresets(next);
    if (currentBill.consigneePreset === editingConsigneePresetId) {
      setCurrentBill((prev) => ({
        ...prev,
        consigneeName: updatedItem.name,
        consigneeAddress: updatedItem.address,
        consigneeGst: updatedItem.gst,
      }));
    }
    setEditingConsigneePresetId(null);
  };

  const handleDeleteConsigneeTemplate = (id: string) => {
    const next = consigneePresets.filter((p) => p.id !== id);
    persistConsigneePresets(next);
    if (currentBill.consigneePreset === id) {
      setCurrentBill((prev) => ({
        ...prev,
        consigneePreset: 'custom',
        consigneeOverride: true,
      }));
    }
  };

  // Sync Vehicles from localStorage and custom events
  useEffect(() => {
    setAvailableVehicles(getStoredVehicles());
    const handleVehiclesUpdate = (e: CustomEvent<Vehicle[]>) => {
      if (e.detail) {
        setAvailableVehicles(e.detail);
      } else {
        setAvailableVehicles(getStoredVehicles());
      }
    };
    window.addEventListener(VEHICLES_CHANGE_EVENT as any, handleVehiclesUpdate);
    return () => {
      window.removeEventListener(VEHICLES_CHANGE_EVENT as any, handleVehiclesUpdate);
    };
  }, []);

  // Sync Drivers from localStorage and custom events
  useEffect(() => {
    setAvailableDrivers(getStoredDrivers());
    const handleDriversUpdate = (e: CustomEvent<Driver[]>) => {
      if (e.detail) {
        setAvailableDrivers(e.detail);
      } else {
        setAvailableDrivers(getStoredDrivers());
      }
    };
    window.addEventListener(DRIVERS_CHANGE_EVENT as any, handleDriversUpdate);
    return () => {
      window.removeEventListener(DRIVERS_CHANGE_EVENT as any, handleDriversUpdate);
    };
  }, []);

  // Initialize all Indian places from GitHub repo and cache
  useEffect(() => {
    initializeIndianPlaces();
  }, []);

  // Prevent mouse wheel from scrolling and changing numbers when input[type="number"] is focused
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      const active = document.activeElement as HTMLElement;
      if (active && active.tagName === 'INPUT' && (active as HTMLInputElement).type === 'number') {
        active.blur();
      }
    };
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleWheel);
  }, []);

  // Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [lockFilter, setLockFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statsPeriod, setStatsPeriod] = useState('month');
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [driverFilter, setDriverFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<string>('bill_desc');

  // Branch / Place state
  const [availableBranches, setAvailableBranches] = useState<string[]>([]);
  const [activeBranchMenuId, setActiveBranchMenuId] = useState<string | number | null>(null);
  const [newBranchInput, setNewBranchInput] = useState('');
  const [editingBranch, setEditingBranch] = useState<string | null>(null);
  const [editingBranchValue, setEditingBranchValue] = useState('');
  const [particularsList, setParticularsList] = useState<string[]>(['CHICKS', 'EGGS', 'EGG SHELLS']);
  const [openFilterDropdown, setOpenFilterDropdown] = useState<string | null>(null);

  // Manual TDS edit modal state
  const [tdsModalBill, setTdsModalBill] = useState<BillData | null>(null);
  const [tdsInput, setTdsInput] = useState('1');

  // Payment received date & amount modal state
  const [paymentModalBill, setPaymentModalBill] = useState<BillData | null>(null);
  const [paymentDateInput, setPaymentDateInput] = useState('');
  const [paymentAmountMode, setPaymentAmountMode] = useState<'same' | 'different'>('same');
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>('');

  // Dropdown menus
  const [activeMenuId, setActiveMenuId] = useState<string | number | null>(null);
  const [particularDropdownOpen, setParticularDropdownOpen] = useState(false);
  const [placeDropdownOpen, setPlaceDropdownOpen] = useState(false);
  const [placeSearchInput, setPlaceSearchInput] = useState('');
  const [placeResults, setPlaceResults] = useState<IndianPlace[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);

  // Elastic splitter resizer state & mobile preview toggle
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(38);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [previewZoom, setPreviewZoom] = useState<number>(0.85);
  const [mobileEditorTab, setMobileEditorTab] = useState<'form' | 'preview'>('form');
  const [isDesktop, setIsDesktop] = useState<boolean>(true);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const previewPanelRef = useRef<HTMLDivElement>(null);
  const isPrintingRef = useRef<boolean>(false);

  // Dynamic screen/container auto-fit calculation for preview
  const calculateFitZoom = useCallback(() => {
    if (typeof window === 'undefined') return 0.85;
    let availableW = 0;
    if (previewPanelRef.current) {
      const clientW = previewPanelRef.current.clientWidth;
      if (clientW > 50) {
        // Leave comfortable padding: 16px on mobile, 32px on desktop/tablet
        availableW = clientW - (window.innerWidth < 640 ? 16 : 32);
      }
    }
    if (!availableW) {
      const w = window.innerWidth;
      if (w < 1024) {
        availableW = w - (w < 640 ? 20 : 36);
      } else {
        availableW = Math.round((w * (100 - leftPanelWidth)) / 100) - 48;
      }
    }
    // 794px is base A4 width at 96 DPI (210mm)
    const fitZoom = availableW / 794;
    return Number(Math.min(1.25, Math.max(0.28, fitZoom)).toFixed(2));
  }, [leftPanelWidth]);

  // Auto-fit A4 preview scale and detect desktop layout
  useEffect(() => {
    const updatePreviewScale = () => {
      if (typeof window !== 'undefined') {
        setIsDesktop(window.innerWidth >= 1024);
        setPreviewZoom(calculateFitZoom());
      }
    };
    updatePreviewScale();
    window.addEventListener('resize', updatePreviewScale);
    return () => window.removeEventListener('resize', updatePreviewScale);
  }, [calculateFitZoom]);

  // Recalculate preview scale whenever mobile user switches to preview tab
  useEffect(() => {
    if (mobileEditorTab === 'preview') {
      const timer = setTimeout(() => {
        setPreviewZoom(calculateFitZoom());
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [mobileEditorTab, calculateFitZoom]);

  // Load persisted width from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('aus_invoice_splitter_width');
      if (saved) {
        const val = parseFloat(saved);
        if (!isNaN(val) && val >= 20 && val <= 75) {
          setLeftPanelWidth(val);
        }
      }
    } catch {}
  }, []);

  // Handle elastic drag
  useEffect(() => {
    if (!isDragging) return;

    const onPointerMove = (e: MouseEvent | TouchEvent) => {
      if (!splitContainerRef.current) return;
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const relativeX = clientX - rect.left;
      const pct = (relativeX / rect.width) * 100;
      const clamped = Math.min(Math.max(pct, 20), 75);
      setLeftPanelWidth(clamped);
    };

    const onPointerUp = () => {
      setIsDragging(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      try {
        localStorage.setItem('aus_invoice_splitter_width', String(leftPanelWidth));
      } catch {}
      requestAnimationFrame(() => {
        setPreviewZoom(calculateFitZoom());
      });
    };

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchmove', onPointerMove);
    window.addEventListener('touchend', onPointerUp);

    return () => {
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
      window.removeEventListener('touchmove', onPointerMove);
      window.removeEventListener('touchend', onPointerUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [isDragging, leftPanelWidth]);

  // Total calculation (direct copy of reference calculateBillTotal)
  const calculateBillTotal = useCallback((bill: BillData): number => {
    let total = 0;
    for (let i = 1; i <= bill.visibleTrips; i++) {
      const trip = bill.trips[i - 1];
      if (trip) {
        const runningKm = trip.closingKm - trip.startingKm;
        total += runningKm * trip.rate;
        if (trip.tollEnabled) {
          total += Number(trip.tollAmount) || 0;
        }
      }
    }
    if (bill.keralaRtoEnabled && bill.keralaRtoMultiplier > 0) {
      total += bill.keralaRtoMultiplier * bill.keralaRtoAmount;
    }
    return Math.round(total);
  }, []);

  // Fetch invoices from Supabase database
  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const supabase = createClient();
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .order('bill_date', { ascending: false });

      if (!error && data) {
        if (data.length > 0) {
          const loadedBills: BillData[] = data.map((item: any) => {
            if (item.raw_data && item.raw_data.trips) {
              return {
                ...item.raw_data,
                id: item.id,
                billNumber: item.bill_number,
                date: item.bill_date,
                vehicleNumber: item.vehicle_number,
                consigneeName: item.raw_data.consigneeName || item.consignee?.name || 'VENKATESHWARA HATCHERIES PVT LTD.',
                consigneeAddress: item.raw_data.consigneeAddress || item.consignee?.address || 'BROILER BRANCH, TN, KA, AP & KL',
                consigneeGst: item.raw_data.consigneeGst || item.consignee?.gst || '33AAACV7247H1ZB (Nilakkottai)',
                consigneePreset: item.raw_data.consigneePreset || item.consignee?.preset || 'broiler_branch',
                consigneeOverride: item.raw_data.consigneeOverride ?? item.consignee?.override ?? false,
                status: item.payment_status || item.raw_data.status || 'unpaid',
                paymentReceivedDate: item.raw_data.paymentReceivedDate || '',
                locked: item.is_locked ?? item.raw_data.locked ?? false,
                updatedAt: item.updated_at || item.created_at,
              };
            }
            // Fallback mapper
            return {
              id: item.id,
              billNumber: item.bill_number,
              date: item.bill_date,
              vehicleNumber: item.vehicle_number,
              consigneePreset: item.consignee?.preset || 'broiler_branch',
              consigneeName: item.consignee?.name || 'VENKATESHWARA HATCHERIES PVT LTD.',
              consigneeAddress: item.consignee?.address || 'BROILER BRANCH, TN, KA, AP & KL',
              consigneeGst: item.consignee?.gst || '33AAACV7247H1ZB (Nilakkottai)',
              consigneeOverride: item.consignee?.override || false,
              activeTrip: 1,
              visibleTrips: item.trips?.length || 1,
              trips: (item.trips || []).map((t: any, idx: number) => ({
                id: idx + 1,
                enabled: true,
                date: t.date || item.bill_date,
                dcNo: t.dcNo || '',
                particulars: t.particulars || t.itemQuantity || '',
                itemName: t.itemName || t.itemType || 'CHICKS',
                itemQuantity: t.itemQuantity || t.quantity || '',
                driverId: t.driverId || '',
                driverName: t.driverName || '',
                driverRate: Number(t.driverRate) || 0,
                route: t.route || (t.places ? t.places.join(', ') : ''),
                startingKm: Number(t.startingKm) || 0,
                closingKm: Number(t.closingKm) || 0,
                rate: Number(t.rate) || 20.27,
                tollEnabled: t.tollEnabled ?? (Number(t.tollAmount || t.tollExpense) > 0),
                tollAmount: Number(t.tollAmount || t.tollExpense) || 0,
              })),
              keralaRtoEnabled: item.expenses?.hasRto ?? false,
              keralaRtoMultiplier: item.expenses?.rtoMultiplier ?? 0,
              keralaRtoAmount: item.expenses?.rtoExpense ?? 0,
              dieselAvgRate: item.expenses?.dieselAvgRate ?? 0,
              rupeesInWordsMode: 'auto',
              rupeesInWordsText: item.amount_in_words || '',
              status: item.payment_status === 'Paid' ? 'paid' : 'unpaid',
              locked: item.is_locked || false,
              updatedAt: item.updated_at || item.created_at,
            };
          });
          loadedBills.sort((a, b) => {
            const numA = parseInt(String(a.billNumber).replace(/\D/g, ''), 10) || 0;
            const numB = parseInt(String(b.billNumber).replace(/\D/g, ''), 10) || 0;
            return numB - numA;
          });
          setBills(loadedBills);
          saveStoredInvoices(loadedBills);
        } else {
          // Zero invoices in Supabase: clear bills state and localStorage
          setBills([]);
          saveStoredInvoices([]);
        }
      }
    } catch (err) {
      console.error('Error loading bills from Supabase:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch drivers from Supabase
  const fetchDrivers = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.from('drivers').select('*').order('name', { ascending: true });
      if (!error && data && data.length > 0) {
        const loaded: Driver[] = data.map((d: any) => ({
          id: d.id,
          name: d.name,
          phone: d.phone || '',
          licenseNumber: d.license_number || '',
          ratePerKm: Number(d.rate_per_km) || 2.50,
          status: (d.status === 'inactive' || d.active === false) ? 'inactive' : 'active',
          joinedDate: d.joined_date || d.created_at || new Date().toISOString(),
        }));
        setAvailableDrivers(loaded);
        saveStoredDrivers(loaded);
      }
    } catch (err) {
      console.error('Error loading drivers from Supabase in InvoiceManager:', err);
    }
  }, []);

  // Fetch vehicles from Supabase
  const fetchVehicles = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.from('vehicles').select('*').order('registration_number', { ascending: true });
      if (!error && data && data.length > 0) {
        const loaded: Vehicle[] = data.map((v: any) => ({
          id: v.id,
          registrationNumber: v.registration_number,
          currentKm: Number(v.current_km) || 0,
          odometerReading: Number(v.current_km) || 0,
          status: v.status || 'active',
          createdAt: v.created_at || new Date().toISOString(),
          updatedAt: v.updated_at || new Date().toISOString(),
        }));
        setAvailableVehicles(loaded);
        saveStoredVehicles(loaded);
      }
    } catch (err) {
      console.error('Error loading vehicles from Supabase in InvoiceManager:', err);
    }
  }, []);

  // Load invoices, drivers, and vehicles from Supabase on mount
  useEffect(() => {
    fetchInvoices();
    fetchDrivers();
    fetchVehicles();
  }, [fetchInvoices, fetchDrivers, fetchVehicles]);

  // Core save function: handles both manual and silent 5s background auto-save
  const saveBillAsync = useCallback(
    async (billToSave: BillData, isSilent: boolean = false) => {
      if (!billToSave || !billToSave.billNumber) {
        notifySaveStatus('saved');
        return;
      }
      isSavingRef.current = true;
      if (!isSilent) {
        setSaving(true);
        setSaveIndicator('saving');
      }
      notifySaveStatus('saving');

      const total = calculateBillTotal(billToSave);
      const words =
        billToSave.rupeesInWordsMode === 'auto'
          ? numberToWords(total)
          : billToSave.rupeesInWordsText;

      const payload = {
        bill_number: String(billToSave.billNumber),
        bill_date: billToSave.date,
        vehicle_number: billToSave.vehicleNumber,
        consignor: {
          name: 'Venkateshwara Hatcheries Pvt Ltd.',
          address: 'Nellakottai Hatcheries, Dindugul DT. TN.',
          gst: '33AAACV7247H1ZB',
        },
        consignee: {
          name: billToSave.consigneeName || 'VENKATESHWARA HATCHERIES PVT LTD.',
          address: billToSave.consigneeAddress || 'BROILER BRANCH, TN, KA, AP & KL',
          gst: billToSave.consigneeGst || '33AAACV7247H1ZB (Nilakkottai)',
          preset: billToSave.consigneePreset || 'broiler_branch',
          override: billToSave.consigneeOverride || false,
        },
        trips: billToSave.trips.slice(0, billToSave.visibleTrips),
        expenses: {
          hasRto: billToSave.keralaRtoEnabled,
          rtoMultiplier: billToSave.keralaRtoMultiplier,
          rtoExpense: billToSave.keralaRtoAmount,
          dieselAvgRate: billToSave.dieselAvgRate,
        },
        net_amount: total,
        amount_in_words: words,
        bank_details: {
          bankName: 'HDFC BANK - DHARAPURAM',
          accountNo: '50200051395768',
          ifscCode: 'HDFC0002786',
        },
        payment_status: billToSave.status,
        is_locked: billToSave.locked || false,
        raw_data: {
          ...billToSave,
          net_amount: total,
          amount_in_words: words,
          updatedAt: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      };

      try {
        const supabase = createClient();
        const { error: upsertError } = await supabase
          .from('invoices')
          .upsert(payload, { onConflict: 'bill_number' });
        if (upsertError) {
          console.error('Supabase upsert invoice error:', upsertError);
        }

        // Update state in background
        setBills((prev) => {
          const filtered = prev.filter((b) => String(b.billNumber) !== String(billToSave.billNumber));
          const updated = [{ ...billToSave, updatedAt: new Date().toISOString() }, ...filtered];
          saveStoredInvoices(updated);
          return updated;
        });

        // Update vehicle current KM with the highest closing KM in this bill
        if (billToSave.vehicleNumber) {
          const maxTripClosingKm = Math.max(
            0,
            ...billToSave.trips.slice(0, billToSave.visibleTrips).map((t) => Number(t.closingKm) || 0)
          );
          if (maxTripClosingKm > 0) {
            updateVehicleKmFromBill(billToSave.vehicleNumber, maxTripClosingKm);
          }
        }

        isDirtyRef.current = false;
        notifySaveStatus('saved', new Date().toISOString());
        if (!isSilent) {
          setSaveIndicator('saved');
          setTimeout(() => setSaveIndicator(null), 3000);
        }
      } catch (err) {
        console.error('Error saving invoice to Supabase:', err);
        // Local fallback
        setBills((prev) => {
          const filtered = prev.filter((b) => String(b.billNumber) !== String(billToSave.billNumber));
          const updated = [{ ...billToSave, updatedAt: new Date().toISOString() }, ...filtered];
          saveStoredInvoices(updated);
          return updated;
        });
        isDirtyRef.current = false;
        notifySaveStatus('saved', new Date().toISOString());
        if (!isSilent) {
          setSaveIndicator('saved');
          setTimeout(() => setSaveIndicator(null), 3000);
        }
      } finally {
        isSavingRef.current = false;
        if (!isSilent) {
          setSaving(false);
        }
      }
    },
    [calculateBillTotal]
  );

  // Seamless 5-second background auto-save (executes quietly without losing focus or resetting caret)
  useEffect(() => {
    const autoSaveTimer = setInterval(() => {
      if (!isDirtyRef.current || isSavingRef.current) return;
      saveBillAsync(currentBillRef.current, true);
    }, 5000);

    return () => clearInterval(autoSaveTimer);
  }, [saveBillAsync]);

  // Listen for manual save and module refresh events from DashboardHeader
  useEffect(() => {
    const handleManualSave = () => {
      if (view !== 'editor' || !isDirtyRef.current || !currentBillRef.current?.billNumber) {
        notifySaveStatus('saved');
        return;
      }
      saveBillAsync(currentBillRef.current, false);
    };

    const handleRefresh = (e: Event) => {
      const custom = e as CustomEvent<{ module: string }>;
      if (!custom.detail || custom.detail.module === 'invoices' || custom.detail.module === 'overview') {
        fetchInvoices();
      }
    };

    window.addEventListener(TRIGGER_MANUAL_SAVE_EVENT, handleManualSave);
    window.addEventListener(REFRESH_MODULE_EVENT as any, handleRefresh);

    return () => {
      window.removeEventListener(TRIGGER_MANUAL_SAVE_EVENT, handleManualSave);
      window.removeEventListener(REFRESH_MODULE_EVENT as any, handleRefresh);
    };
  }, [saveBillAsync, fetchInvoices, view]);

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest('.bill-card-menu') && !(e.target as HTMLElement).closest('.context-menu')) {
        setActiveMenuId(null);
      }
      if (!(e.target as HTMLElement).closest('.branch-dropdown-container')) {
        setActiveBranchMenuId(null);
      }
      if (!(e.target as HTMLElement).closest('.filter-dropdown-container')) {
        setOpenFilterDropdown(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Initialize and listen to branch/place changes
  useEffect(() => {
    setAvailableBranches(getStoredBranches());
    setParticularsList(getStoredParticulars());
    const handleBranchesUpdate = (e: any) => {
      setAvailableBranches(e.detail || getStoredBranches());
    };
    window.addEventListener(BRANCHES_CHANGE_EVENT as any, handleBranchesUpdate);
    return () => window.removeEventListener(BRANCHES_CHANGE_EVENT as any, handleBranchesUpdate);
  }, []);

  const currentTotal = useMemo(() => calculateBillTotal(currentBill), [currentBill]);

  // Aggregate Driver Salaries for the active bill
  const billDriverSummaries = useMemo(() => {
    const map: Record<string, { name: string; totalKm: number; rate: number; totalSalary: number; tripCount: number }> = {};
    for (const t of currentBill.trips.slice(0, currentBill.visibleTrips)) {
      const name = t.driverName || (availableDrivers.find((d) => d.id === t.driverId)?.name) || '';
      if (!name) continue;
      const runningKm = Math.max(0, (Number(t.closingKm) || 0) - (Number(t.startingKm) || 0));
      const rate = Number(t.driverRate) || 0;
      const salary = runningKm * rate;
      if (!map[name]) {
        map[name] = { name, totalKm: 0, rate, totalSalary: 0, tripCount: 0 };
      }
      map[name].totalKm += runningKm;
      map[name].totalSalary += salary;
      map[name].tripCount += 1;
    }
    return Object.values(map);
  }, [currentBill.trips, currentBill.visibleTrips, availableDrivers]);

  // Sync words if in auto mode
  useEffect(() => {
    if (currentBill.rupeesInWordsMode === 'auto') {
      const words = numberToWords(currentTotal);
      if (words !== currentBill.rupeesInWordsText) {
        setCurrentBill((prev) => ({ ...prev, rupeesInWordsText: words }));
      }
    }
  }, [currentTotal, currentBill.rupeesInWordsMode]);

  // Progressive reveal search across all Indian places
  useEffect(() => {
    const trimmed = placeSearchInput.trim();
    if (!trimmed) {
      setPlaceResults([]);
      setIsSearchingPlaces(false);
      return;
    }

    const results = searchIndianPlaces(trimmed, 15);
    setPlaceResults(results);
    setIsSearchingPlaces(false);
  }, [placeSearchInput]);

  // Filter and sort bills list for Dashboard
  const filteredBills = useMemo(() => {
    return bills
      .filter((bill) => {
        // Search across any details in the invoice bill page
        const search = searchTerm.toLowerCase().trim();
        if (search) {
          const totalAmount = calculateBillTotal(bill);
          const totalAmountStr = String(totalAmount);
          const formattedAmt = totalAmount.toLocaleString('en-IN');
          const paymentStr = bill.status === 'paid' ? 'received paid' : 'not received unpaid pending';
          const lockStr = bill.locked ? 'locked' : 'unlocked';

          const matchesMain =
            String(bill.billNumber).toLowerCase().includes(search) ||
            (bill.date && bill.date.toLowerCase().includes(search)) ||
            (bill.paymentReceivedDate && bill.paymentReceivedDate.toLowerCase().includes(search)) ||
            (bill.vehicleNumber && bill.vehicleNumber.toLowerCase().includes(search)) ||
            (bill.branch && bill.branch.toLowerCase().includes(search)) ||
            (bill.consigneeName && bill.consigneeName.toLowerCase().includes(search)) ||
            (bill.consigneeAddress && bill.consigneeAddress.toLowerCase().includes(search)) ||
            (bill.consigneeGst && bill.consigneeGst.toLowerCase().includes(search)) ||
            paymentStr.includes(search) ||
            lockStr.includes(search) ||
            totalAmountStr.includes(search) ||
            formattedAmt.toLowerCase().includes(search);

          const matchesTrips = bill.trips.slice(0, bill.visibleTrips).some((t) => {
            return (
              (t.driverName && t.driverName.toLowerCase().includes(search)) ||
              (t.route && t.route.toLowerCase().includes(search)) ||
              (t.particulars && t.particulars.toLowerCase().includes(search)) ||
              (t.dcNo && String(t.dcNo).toLowerCase().includes(search)) ||
              (t.itemName && t.itemName.toLowerCase().includes(search)) ||
              (t.itemQuantity && String(t.itemQuantity).toLowerCase().includes(search)) ||
              String(t.startingKm).includes(search) ||
              String(t.closingKm).includes(search) ||
              String(t.rate).includes(search) ||
              (t.tollAmount && String(t.tollAmount).includes(search))
            );
          });

          if (!matchesMain && !matchesTrips) return false;
        }

        // Status filter
        if (statusFilter && bill.status !== statusFilter) return false;

        // Lock filter
        if (lockFilter === 'locked' && !bill.locked) return false;
        if (lockFilter === 'unlocked' && bill.locked) return false;

        // Vehicle filter
        if (vehicleFilter && bill.vehicleNumber !== vehicleFilter) return false;

        // Driver filter
        if (driverFilter) {
          const hasDriver = bill.trips
            .slice(0, bill.visibleTrips)
            .some((t) => t.driverName?.toLowerCase() === driverFilter.toLowerCase());
          if (!hasDriver) return false;
        }

        // Month / 15-Day Period filter
        if (monthFilter === '__15days__') {
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          const start = new Date(today);
          start.setDate(start.getDate() - 14);
          start.setHours(0, 0, 0, 0);
          const ts = parseDateToTimestamp(bill.date);
          if (!ts || ts < start.getTime() || ts > today.getTime()) return false;
        } else if (monthFilter && bill.date) {
          const parts = bill.date.split('-');
          if (parts.length === 3) {
            const billMonth = `${parts[1]}-${parts[2]}`;
            if (billMonth !== monthFilter) return false;
          }
        }

        // Branch / Place filter
        if (branchFilter) {
          if (branchFilter === '__unassigned__') {
            if (bill.branch && bill.branch.trim() !== '') return false;
          } else {
            if ((bill.branch || '').toLowerCase() !== branchFilter.toLowerCase()) return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        // Parse numerical bill numbers (e.g. 426, 425)
        const numA = parseInt(String(a.billNumber).replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(String(b.billNumber).replace(/\D/g, ''), 10) || 0;

        if (sortOrder === 'bill_asc') {
          return numA - numB;
        }
        if (sortOrder === 'amount_desc') {
          return calculateBillTotal(b) - calculateBillTotal(a);
        }
        if (sortOrder === 'amount_asc') {
          return calculateBillTotal(a) - calculateBillTotal(b);
        }
        if (sortOrder === 'date_desc') {
          return new Date(b.updatedAt || b.date).getTime() - new Date(a.updatedAt || a.date).getTime();
        }
        if (sortOrder === 'date_asc') {
          return new Date(a.updatedAt || a.date).getTime() - new Date(b.updatedAt || b.date).getTime();
        }

        // DEFAULT: Highest number 1st and lower number down (descending order)
        return numB - numA;
      });
  }, [
    bills,
    searchTerm,
    statusFilter,
    lockFilter,
    vehicleFilter,
    driverFilter,
    monthFilter,
    branchFilter,
    sortOrder,
    calculateBillTotal,
  ]);

  // Dictionary for strict i18n per instructions.md
  const dict = getDictionary('en');

  // Strict pagination per instructions.md (max 20 items per page)
  const ITEMS_PER_PAGE = 20;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, lockFilter, vehicleFilter, driverFilter, monthFilter, branchFilter, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredBills.length / ITEMS_PER_PAGE));
  const paginatedBills = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredBills.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredBills, currentPage]);

  // Stats calculation using Total Receivable Amount (after TDS deduction)
  const stats = useMemo(() => {
    const totalBills = bills.length;
    let received = 0;
    let pending = 0;
    let totalReceivable = 0;
    let totalGross = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let totalTrips = 0;
    let totalKm = 0;

    bills.forEach((b) => {
      const grossAmt = calculateBillGrossTotal(b);
      totalGross += grossAmt;
      const recAmt = calculateBillReceivable(b);
      totalReceivable += recAmt;
      if (b.status === 'paid') {
        const actualReceived =
          b.receivedAmount !== undefined && !isNaN(Number(b.receivedAmount))
            ? Number(b.receivedAmount)
            : recAmt;
        received += actualReceived;
        paidCount++;
      } else {
        pending += recAmt;
        pendingCount++;
      }
      const visibleTrips = b.visibleTrips ?? b.trips?.length ?? 0;
      const trips = (b.trips || []).slice(0, visibleTrips);
      trips.forEach((t) => {
        if (t.enabled !== false) {
          totalTrips++;
          const closing = Number(t.closingKm) || 0;
          const starting = Number(t.startingKm) || 0;
          const km = Math.max(0, closing - starting);
          totalKm += km;
        }
      });
    });

    return { totalBills, received, pending, totalReceivable, totalGross, paidCount, pendingCount, totalTrips, totalKm };
  }, [bills]);

  // Pure Database KPI Cards for Invoices
  const invoiceCards = useMemo<KpiCardDefinition[]>(() => {
    let thisMonthGross = 0;
    let thisMonthBillCount = 0;
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    bills.forEach((b) => {
      const parsedMonth = parseMonthFromDate(b.date);
      if (parsedMonth?.key === currentMonthKey) {
        thisMonthGross += calculateBillGrossTotal(b);
        thisMonthBillCount += 1;
      }
    });

    const collectionRate =
      stats.totalReceivable > 0
        ? Math.round((stats.received / stats.totalReceivable) * 100)
        : 0;

    const avgBillGross =
      bills.length > 0 ? Math.round(stats.totalGross / bills.length) : 0;

    return [
      {
        key: 'net_receivable',
        title: 'Net Receivable',
        value: `₹ ${Math.round(stats.totalReceivable).toLocaleString('en-IN')}`,
        subtitle: 'After TDS cut (Revenue)',
        icon: 'receipt',
        color: 'blue',
        description: 'Net receivable amount after TDS deduction considered as revenue',
      },
      {
        key: 'gross_invoiced',
        title: 'Gross Invoiced',
        value: `₹ ${Math.round(stats.totalGross).toLocaleString('en-IN')}`,
        subtitle: 'Pre-tax billing total',
        icon: 'fileText',
        color: 'purple',
        description: 'Total cumulative gross invoiced across all bills',
      },
      {
        key: 'received_paid',
        title: 'Received (Paid)',
        value: `₹ ${Math.round(stats.received).toLocaleString('en-IN')}`,
        subtitle: `${stats.paidCount} of ${stats.totalBills} bills cleared`,
        icon: 'check',
        color: 'emerald',
        description: 'Cleared and collected receivables',
      },
      {
        key: 'pending_unpaid',
        title: 'Pending (Unpaid)',
        value: `₹ ${Math.round(stats.pending).toLocaleString('en-IN')}`,
        subtitle: `${stats.pendingCount} bills outstanding`,
        icon: 'clock',
        color: 'amber',
        description: 'Unpaid outstanding bills awaiting payment',
      },
      {
        key: 'total_bills',
        title: 'Total Bills',
        value: `${bills.length} Bills`,
        subtitle: `${filteredBills.length} in current view`,
        icon: 'percent',
        color: 'slate',
        description: 'Total bills generated in system',
      },
      {
        key: 'total_distance',
        title: 'Fleet Trips & KM',
        value: `${stats.totalKm.toLocaleString('en-IN')} KM`,
        subtitle: `${stats.totalTrips} completed trips`,
        icon: 'truck',
        color: 'indigo',
        description: 'Cumulative kilometers and completed freight trips',
      },
      {
        key: 'this_month_invoiced',
        title: 'This Month Billed',
        value: `₹ ${Math.round(thisMonthGross).toLocaleString('en-IN')}`,
        subtitle: `${thisMonthBillCount} bills in current month`,
        icon: 'calendar',
        color: 'cyan',
        description: 'Gross billing invoiced in current calendar month',
      },
      {
        key: 'collection_rate',
        title: 'Collection Rate',
        value: `${collectionRate}%`,
        subtitle: `₹ ${Math.round(stats.received).toLocaleString('en-IN')} collected`,
        icon: 'trending',
        color: 'emerald',
        description: 'Percentage of invoiced revenue successfully cleared',
      },
      {
        key: 'avg_bill_amount',
        title: 'Avg Bill Amount',
        value: `₹ ${avgBillGross.toLocaleString('en-IN')}`,
        subtitle: 'Average gross bill value',
        icon: 'wallet',
        color: 'rose',
        description: 'Average billing amount per freight invoice',
      },
    ];
  }, [bills, filteredBills.length, stats]);

  const defaultInvoiceKeys = [
    'net_receivable',
    'gross_invoiced',
    'received_paid',
    'pending_unpaid',
    'total_bills',
    'total_distance',
  ];

  // Distinct vehicles for dropdown
  const vehicleOptions = useMemo(() => {
    return Array.from(new Set(bills.map((b) => b.vehicleNumber))).filter(Boolean);
  }, [bills]);

  // Distinct drivers for dropdown
  const driverOptions = useMemo(() => {
    const fromTrips = bills.flatMap((b) => b.trips.slice(0, b.visibleTrips).map((t) => t.driverName)).filter(Boolean);
    const fromAvailable = availableDrivers.map((d) => d.name).filter(Boolean);
    return Array.from(new Set([...fromTrips, ...fromAvailable])).sort();
  }, [bills, availableDrivers]);

  // Distinct months (e.g. "11-2026")
  const monthOptions = useMemo(() => {
    const months = new Set<string>();
    bills.forEach((b) => {
      if (b.date) {
        const parts = b.date.split('-');
        if (parts.length === 3) {
          months.add(`${parts[1]}-${parts[2]}`);
        }
      }
    });
    return Array.from(months).sort().reverse();
  }, [bills]);

  const formatMonthLabel = (m: string) => {
    const [mm, yyyy] = m.split('-');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(mm, 10) - 1;
    return `${monthNames[idx] || mm} ${yyyy}`;
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchTerm.trim()) count++;
    if (statusFilter) count++;
    if (lockFilter) count++;
    if (vehicleFilter) count++;
    if (branchFilter) count++;
    if (driverFilter) count++;
    if (monthFilter) count++;
    if (sortOrder !== 'bill_desc') count++;
    return count;
  }, [searchTerm, statusFilter, lockFilter, vehicleFilter, branchFilter, driverFilter, monthFilter, sortOrder]);

  const handleResetFilters = useCallback(() => {
    setSearchTerm('');
    setStatusFilter('');
    setLockFilter('');
    setDateFilter('');
    setVehicleFilter('');
    setBranchFilter('');
    setDriverFilter('');
    setMonthFilter('');
    setSortOrder('bill_desc');
    setOpenFilterDropdown(null);
  }, []);

  // Dashboard actions
  const formatTodayDDMMYYYY = () => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  };

  const applyPaymentStatusUpdate = async (
    billId: string | number,
    newStatus: 'paid' | 'unpaid',
    receivedDate: string,
    receivedAmt?: number,
    receivedMode?: 'same' | 'different'
  ) => {
    const nowIso = new Date().toISOString();
    const updatedBills = bills.map((b) => {
      if (b.id === billId || b.billNumber === billId) {
        const newLocked = newStatus === 'paid' ? true : b.locked;
        return {
          ...b,
          status: newStatus,
          paymentReceivedDate: newStatus === 'paid' ? receivedDate : '',
          receivedAmount: newStatus === 'paid' ? receivedAmt : undefined,
          receivedAmountMode: newStatus === 'paid' ? receivedMode : undefined,
          locked: newLocked,
          updatedAt: nowIso,
        };
      }
      return b;
    });
    setBills(updatedBills);
    saveStoredInvoices(updatedBills);

    const target = updatedBills.find((b) => b.id === billId || b.billNumber === billId);
    if (target) {
      if (currentBill.billNumber === target.billNumber) setCurrentBill(target);
      try {
        const supabase = createClient();
        await supabase
          .from('invoices')
          .update({
            payment_status: target.status,
            is_locked: target.locked,
            raw_data: {
              ...target,
              status: target.status,
              paymentReceivedDate: target.paymentReceivedDate || '',
              receivedAmount: target.receivedAmount,
              receivedAmountMode: target.receivedAmountMode,
              locked: target.locked,
              updatedAt: nowIso,
            },
            updated_at: nowIso,
          })
          .eq('bill_number', target.billNumber);
      } catch (err) {
        console.error('Error updating status in Supabase:', err);
      }
    }
  };

  const openPaymentModal = (target: BillData, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const expectedRec = calculateBillReceivable(target);
    const hasCustomAmt =
      target.receivedAmount !== undefined &&
      !isNaN(Number(target.receivedAmount)) &&
      (target.receivedAmountMode === 'different' ||
        Math.round(Number(target.receivedAmount)) !== Math.round(expectedRec));
    setPaymentModalBill(target);
    setPaymentDateInput(target.paymentReceivedDate || formatTodayDDMMYYYY());
    setPaymentAmountMode(hasCustomAmt ? 'different' : 'same');
    setPaymentAmountInput(
      String(target.receivedAmount !== undefined ? target.receivedAmount : expectedRec)
    );
    setActiveMenuId(null);
  };

  const handleTogglePaymentStatus = async (billId: string | number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const target = bills.find((b) => b.id === billId || b.billNumber === billId);
    if (!target) return;

    if (target.status !== 'paid') {
      openPaymentModal(target);
      return;
    }

    // Already paid -> mark as Not Received and clear received date & amount
    await applyPaymentStatusUpdate(billId, 'unpaid', '');
    setActiveMenuId(null);
  };

  const handleConfirmPaymentReceived = async () => {
    if (!paymentModalBill) return;
    const chosenDate = paymentDateInput.trim() || formatTodayDDMMYYYY();
    const expectedRec = calculateBillReceivable(paymentModalBill);
    const parsedCustom = parseFloat(paymentAmountInput);
    const finalAmt =
      paymentAmountMode === 'same'
        ? expectedRec
        : isNaN(parsedCustom)
        ? expectedRec
        : parsedCustom;
    const targetId = paymentModalBill.id || paymentModalBill.billNumber;
    setPaymentModalBill(null);
    await applyPaymentStatusUpdate(targetId, 'paid', chosenDate, finalAmt, paymentAmountMode);
  };

  const handleToggleLock = async (billId: string | number) => {
    const updatedBills = bills.map((b) => {
      if (b.id === billId || b.billNumber === billId) {
        return { ...b, locked: !b.locked, updatedAt: new Date().toISOString() };
      }
      return b;
    });
    setBills(updatedBills);
    saveStoredInvoices(updatedBills);
    const target = updatedBills.find((b) => b.id === billId || b.billNumber === billId);
    if (target) {
      if (currentBill.billNumber === target.billNumber) setCurrentBill(target);
      try {
        const supabase = createClient();
        await supabase
          .from('invoices')
          .update({ is_locked: target.locked, updated_at: new Date().toISOString() })
          .eq('bill_number', target.billNumber);
      } catch (err) {
        console.error('Error updating lock state in Supabase:', err);
      }
    }
    setActiveMenuId(null);
  };

  const handleDeleteBill = async (billId: string | number) => {
    if (!window.confirm('Are you sure you want to delete this bill?')) return;
    const target = bills.find(
      (b) => String(b.id) === String(billId) || String(b.billNumber) === String(billId)
    );
    setBills((prev) => {
      const filtered = prev.filter(
        (b) => String(b.id) !== String(billId) && String(b.billNumber) !== String(billId)
      );
      saveStoredInvoices(filtered);
      return filtered;
    });
    setActiveMenuId(null);

    const billNumToDelete = target ? target.billNumber : billId;
    try {
      const supabase = createClient();
      await supabase.from('invoices').delete().eq('bill_number', String(billNumToDelete));
      if (target?.id) {
        await supabase.from('invoices').delete().eq('id', target.id);
      }
    } catch (err) {
      console.error('Error deleting bill from Supabase:', err);
    }
  };

  const handleDuplicateBill = (bill: BillData) => {
    const existingNums = bills
      .map((b) => parseInt(String(b.billNumber).replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n) && n > 0);
    const nextBillNo = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;

    const duplicated: BillData = {
      ...bill,
      id: undefined,
      billNumber: nextBillNo,
      date: formatDateToDDMMYYYY(new Date()),
      status: 'unpaid',
      locked: false,
      updatedAt: new Date().toISOString(),
    };

    openEditor(duplicated);
    setActiveMenuId(null);
  };

  const handleAssignBranch = async (billNumber: string | number, branchName: string) => {
    const updatedBills = bills.map((b) => {
      if (String(b.billNumber) === String(billNumber)) {
        return { ...b, branch: branchName, updatedAt: new Date().toISOString() };
      }
      return b;
    });
    setBills(updatedBills);
    saveStoredInvoices(updatedBills);
    setActiveBranchMenuId(null);

    const target = updatedBills.find((b) => String(b.billNumber) === String(billNumber));
    if (target) {
      if (String(currentBill.billNumber) === String(target.billNumber)) setCurrentBill(target);
      try {
        const supabase = createClient();
        await supabase
          .from('invoices')
          .update({
            raw_data: {
              ...target,
              branch: branchName,
              updatedAt: target.updatedAt,
            },
            updated_at: new Date().toISOString(),
          })
          .eq('bill_number', String(target.billNumber));
      } catch (err) {
        console.error('Error updating branch in Supabase:', err);
      }
    }
  };

  const handleAddBranch = (currentBillNumber?: string | number) => {
    const trimmed = newBranchInput.trim();
    if (!trimmed) return;
    if (!availableBranches.some((b) => b.toLowerCase() === trimmed.toLowerCase())) {
      const nextBranches = [...availableBranches, trimmed];
      setAvailableBranches(nextBranches);
      saveStoredBranches(nextBranches);
    }
    if (currentBillNumber) {
      handleAssignBranch(currentBillNumber, trimmed);
    }
    setNewBranchInput('');
  };

  const handleDeleteBranch = (branchToDelete: string) => {
    const nextBranches = availableBranches.filter((b) => b !== branchToDelete);
    setAvailableBranches(nextBranches);
    saveStoredBranches(nextBranches);
    if (branchFilter === branchToDelete) {
      setBranchFilter('');
    }
  };

  const handleEditBranch = (oldBranch: string, newBranch: string) => {
    const cleanNew = newBranch.trim();
    if (!cleanNew) {
      setEditingBranch(null);
      return;
    }
    const nextBranches = availableBranches.map((b) =>
      b.toLowerCase() === oldBranch.toLowerCase() ? cleanNew : b
    );
    setAvailableBranches(nextBranches);
    saveStoredBranches(nextBranches);
    if (branchFilter.toLowerCase() === oldBranch.toLowerCase()) {
      setBranchFilter(cleanNew);
    }
    setEditingBranch(null);
  };

  const handleSaveTds = async () => {
    if (!tdsModalBill) return;
    const rate = parseFloat(tdsInput);
    const validRate = isNaN(rate) || rate < 0 ? 1 : Math.round(rate * 100) / 100;

    const updatedBills = bills.map((b) => {
      if (String(b.billNumber) === String(tdsModalBill.billNumber)) {
        return { ...b, tdsPercentage: validRate, updatedAt: new Date().toISOString() };
      }
      return b;
    });
    setBills(updatedBills);
    saveStoredInvoices(updatedBills);

    const target = updatedBills.find((b) => String(b.billNumber) === String(tdsModalBill.billNumber));
    if (target) {
      if (String(currentBill.billNumber) === String(target.billNumber)) setCurrentBill(target);
      try {
        const supabase = createClient();
        await supabase
          .from('invoices')
          .update({
            raw_data: {
              ...target,
              tdsPercentage: validRate,
              updatedAt: target.updatedAt,
            },
            updated_at: new Date().toISOString(),
          })
          .eq('bill_number', String(target.billNumber));
      } catch (err) {
        console.error('Error updating TDS in Supabase:', err);
      }
    }
    setTdsModalBill(null);
  };

  const handleCreateNewBill = () => {
    const existingNums = bills
      .map((b) => parseInt(String(b.billNumber).replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n) && n > 0);
    const nextBillNo = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;

    const newBill: BillData = {
      billNumber: nextBillNo,
      date: formatDateToDDMMYYYY(new Date()),
      vehicleNumber: currentBill.vehicleNumber || (availableVehicles[0]?.registrationNumber ?? ''),
      consigneePreset: 'broiler_branch',
      consigneeName: 'VENKATESHWARA HATCHERIES PVT LTD.',
      consigneeAddress: 'BROILER BRANCH, TN, KA, AP & KL',
      consigneeGst: '33AAACV7247H1ZB (Nilakkottai)',
      consigneeOverride: false,
      activeTrip: 1,
      visibleTrips: 1,
      trips: [
        {
          id: 1,
          enabled: true,
          date: formatDateToDDMMYYYY(new Date()),
          dcNo: '',
          particulars: '',
          itemName: '',
          itemQuantity: '',
          driverId: '',
          driverName: '',
          route: '',
          startingKm: 300000,
          closingKm: 300000,
          rate: savedDefaultRate,
          tollEnabled: false,
          tollAmount: 0,
        },
        { id: 2, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', route: '', startingKm: 0, closingKm: 0, rate: savedDefaultRate, tollEnabled: false, tollAmount: 0 },
        { id: 3, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', route: '', startingKm: 0, closingKm: 0, rate: savedDefaultRate, tollEnabled: false, tollAmount: 0 },
        { id: 4, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', route: '', startingKm: 0, closingKm: 0, rate: savedDefaultRate, tollEnabled: false, tollAmount: 0 },
        { id: 5, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', route: '', startingKm: 0, closingKm: 0, rate: savedDefaultRate, tollEnabled: false, tollAmount: 0 },
        { id: 6, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', route: '', startingKm: 0, closingKm: 0, rate: savedDefaultRate, tollEnabled: false, tollAmount: 0 },
      ],
      keralaRtoEnabled: false,
      keralaRtoMultiplier: 0,
      keralaRtoAmount: 0,
      dieselAvgRate: 0,
      rupeesInWordsMode: 'auto',
      rupeesInWordsText: 'Zero Only.',
      status: 'unpaid',
      locked: false,
      updatedAt: new Date().toISOString(),
    };

    openEditor(newBill);
  };

  // Editor Actions (matching reference invoice.js)
  const activeTrip = currentBill.trips[currentBill.activeTrip - 1] || currentBill.trips[0];

  const updateActiveTripFields = useCallback((updates: Partial<TripItem>) => {
    setCurrentBill((prev) => {
      const activeIdx = (prev.activeTrip || 1) - 1;
      const updatedTrips = [...prev.trips];
      const currentTrip = updatedTrips[activeIdx] || updatedTrips[0];
      const mergedTrip: TripItem = { ...currentTrip, ...updates };

      if (updates.startingKm !== undefined) {
        mergedTrip.startingKm = parseFloat(String(updates.startingKm)) || 0;
      }
      if (updates.closingKm !== undefined) {
        const parsedClosing = parseFloat(String(updates.closingKm)) || 0;
        mergedTrip.closingKm = parsedClosing;
      }
      if (updates.rate !== undefined) {
        mergedTrip.rate = parseFloat(String(updates.rate)) || 0;
      }
      if (updates.dcNo !== undefined) {
        mergedTrip.dcNo = updates.dcNo;
      }
      if (updates.driverRate !== undefined) {
        mergedTrip.driverRate = parseFloat(String(updates.driverRate)) || 0;
      }
      if (updates.itemQuantity !== undefined && mergedTrip.itemName) {
        mergedTrip.particulars = updates.itemQuantity ? `${mergedTrip.itemName} - ${updates.itemQuantity}` : mergedTrip.itemName;
      }

      updatedTrips[activeIdx] = mergedTrip;
      return { ...prev, trips: updatedTrips };
    });
  }, []);

  const updateActiveTripField = useCallback((field: keyof TripItem, value: any) => {
    updateActiveTripFields({ [field]: value });
  }, [updateActiveTripFields]);

  const selectParticular = useCallback((item: string) => {
    setCurrentBill((prev) => {
      const activeIdx = (prev.activeTrip || 1) - 1;
      const updatedTrips = [...prev.trips];
      const currentTrip = updatedTrips[activeIdx] || updatedTrips[0];
      const newParticulars = currentTrip.itemQuantity ? `${item} - ${currentTrip.itemQuantity}` : item;
      updatedTrips[activeIdx] = {
        ...currentTrip,
        itemName: item,
        particulars: newParticulars,
      };
      return { ...prev, trips: updatedTrips };
    });
    setParticularDropdownOpen(false);
  }, []);

  const selectPlace = (place: string, saveAsCustom = false) => {
    const trimmed = place.trim();
    if (!trimmed) return;

    // Permanently save custom place so next time user searches it, it appears automatically
    if (saveAsCustom) {
      addCustomIndianPlace(trimmed);
    }

    const currentRoute = activeTrip.route || '';
    const places = currentRoute
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    if (!places.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      places.push(trimmed);
      const newRoute = places.join(', ');
      updateActiveTripField('route', newRoute);
    }
    setPlaceSearchInput('');
    setPlaceDropdownOpen(false);
  };

  const removePlace = (placeToRemove: string) => {
    const currentRoute = activeTrip.route || '';
    const places = currentRoute
      .split(',')
      .map((p) => p.trim())
      .filter((p) => Boolean(p) && p !== placeToRemove);
    updateActiveTripField('route', places.join(', '));
  };

  const addTrip = () => {
    if (currentBill.visibleTrips < 6) {
      const nextVis = currentBill.visibleTrips + 1;
      const updatedTrips = [...currentBill.trips];
      const prevTrip = updatedTrips[currentBill.visibleTrips - 1];
      const nextStart = prevTrip ? prevTrip.closingKm : 300000;

      updatedTrips[nextVis - 1] = {
        ...updatedTrips[nextVis - 1],
        date: formatDateToDDMMYYYY(new Date()),
        dcNo: '',
        particulars: '',
        itemName: '',
        itemQuantity: '',
        route: '',
        startingKm: nextStart,
        closingKm: nextStart,
        rate: prevTrip ? prevTrip.rate : 20.27,
        tollEnabled: false,
        tollAmount: 0,
      };

      setCurrentBill((prev) => ({
        ...prev,
        visibleTrips: nextVis,
        activeTrip: nextVis,
        trips: updatedTrips,
      }));
    }
  };

  const handleConfirmDeleteTrip = (tripNumber: number) => {
    if (tripNumber <= 1 || currentBill.visibleTrips <= 1) return;
    const tripIdx = tripNumber - 1;
    const updatedTrips = [...currentBill.trips];
    updatedTrips.splice(tripIdx, 1);
    updatedTrips.push({
      id: 6,
      enabled: true,
      date: '',
      dcNo: '',
      particulars: '',
      itemName: '',
      itemQuantity: '',
      driverId: '',
      driverName: '',
      route: '',
      startingKm: 0,
      closingKm: 0,
      rate: 20.27,
      tollEnabled: false,
      tollAmount: 0,
    });
    const reindexed = updatedTrips.map((t, idx) => ({ ...t, id: idx + 1 }));
    const nextVis = currentBill.visibleTrips - 1;
    const nextActive = currentBill.activeTrip >= tripNumber
      ? Math.max(1, currentBill.activeTrip - 1)
      : currentBill.activeTrip;

    setCurrentBill((prev) => ({
      ...prev,
      visibleTrips: nextVis,
      activeTrip: Math.min(nextActive, nextVis),
      trips: reindexed,
    }));
  };

  const moveTrip = (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentBill.visibleTrips) return;

    const updatedTrips = [...currentBill.trips];
    const temp = updatedTrips[index];
    updatedTrips[index] = updatedTrips[targetIndex];
    updatedTrips[targetIndex] = temp;

    const reindexed = updatedTrips.map((t, idx) => ({ ...t, id: idx + 1 }));

    setCurrentBill((prev) => ({
      ...prev,
      trips: reindexed,
      activeTrip: targetIndex + 1,
    }));
  };

  const handleToggleTripMenu = (e: React.MouseEvent<HTMLButtonElement>, tripIndex: number, trip: TripItem) => {
    e.stopPropagation();
    if (activeTripMenu && activeTripMenu.trip.id === trip.id) {
      setActiveTripMenu(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 230;
    const menuHeight = 175;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    // Decide whether to pop upward or downward dynamically based on available viewport space
    const openUpward = spaceBelow < menuHeight && spaceAbove > spaceBelow;

    let top = openUpward ? rect.top - menuHeight - 6 : rect.bottom + 6;
    if (top < 10) top = 10;
    if (top + menuHeight > window.innerHeight - 10) {
      top = window.innerHeight - menuHeight - 10;
    }

    // Dynamic horizontal placement: align to right of 3-dots button, but keep fully inside screen
    let left = rect.right - menuWidth;
    if (left < 10) {
      left = Math.max(10, rect.left);
    }
    if (left + menuWidth > window.innerWidth - 10) {
      left = window.innerWidth - menuWidth - 10;
    }

    setActiveTripMenu({
      top,
      left,
      openUpward,
      tripIndex,
      trip,
    });
  };

  const handleInitiateMoveToExisting = (tripIndex: number, trip: TripItem) => {
    setActiveTripMenu(null);
    const otherBills = bills.filter((b) => String(b.billNumber) !== String(currentBill.billNumber));
    setTargetBillNumber(otherBills[0] ? String(otherBills[0].billNumber) : '');
    setTargetSlotMode('append');
    setTargetReplaceSlot(1);
    setTargetSearchQuery('');
    setSwitchAfterMove(true);
    setTripToMove({ tripIndex, trip });
  };

  const handleInitiateMoveToNew = (tripIndex: number, trip: TripItem) => {
    setActiveTripMenu(null);
    const existingNums = bills
      .map((b) => parseInt(String(b.billNumber).replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n) && n > 0);
    const nextBillNo = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;

    setNewBillNumberInput(String(nextBillNo));
    setNewBillDateInput(trip.date || formatDateToDDMMYYYY(new Date()));
    setNewBillVehicleInput(currentBill.vehicleNumber || (availableVehicles[0]?.registrationNumber ?? ''));
    setNewBillConsigneePreset(currentBill.consigneePreset || 'broiler_branch');
    setNewBillError('');
    setTripToMoveToNew({ tripIndex, trip });
  };

  const handleMoveTripToExistingConfirm = async () => {
    if (!tripToMove) return;
    const target = bills.find((b) => String(b.billNumber) === String(targetBillNumber));
    if (!target) {
      alert('Please select a valid destination invoice.');
      return;
    }

    setMoveSubmitting(true);
    try {
      const movingTrip = { ...tripToMove.trip };
      const targetTrips = [...target.trips];
      let nextTargetVisible = target.visibleTrips;

      if (targetSlotMode === 'append') {
        if (target.visibleTrips >= 6) {
          alert(`Invoice #${target.billNumber} already has the maximum of 6 trips. Please choose a trip slot to replace.`);
          setMoveSubmitting(false);
          return;
        }
        const insertIndex = target.visibleTrips;
        targetTrips[insertIndex] = {
          ...movingTrip,
          id: insertIndex + 1,
          enabled: true,
        };
        nextTargetVisible = insertIndex + 1;
      } else {
        const replaceIdx = targetReplaceSlot - 1;
        targetTrips[replaceIdx] = {
          ...movingTrip,
          id: replaceIdx + 1,
          enabled: true,
        };
        if (replaceIdx >= nextTargetVisible) {
          nextTargetVisible = replaceIdx + 1;
        }
      }

      const reindexedTargetTrips = targetTrips.map((t, idx) => ({ ...t, id: idx + 1 }));
      const updatedTargetBill: BillData = {
        ...target,
        visibleTrips: nextTargetVisible,
        trips: reindexedTargetTrips,
        updatedAt: new Date().toISOString(),
      };

      // Update current (source) bill
      let updatedSourceBill: BillData;
      if (currentBill.visibleTrips > 1) {
        const sourceIdx = tripToMove.tripIndex;
        const updatedSourceTrips = [...currentBill.trips];
        updatedSourceTrips.splice(sourceIdx, 1);
        updatedSourceTrips.push({
          id: 6,
          enabled: true,
          date: '',
          dcNo: '',
          particulars: '',
          itemName: '',
          itemQuantity: '',
          driverId: '',
          driverName: '',
          route: '',
          startingKm: 0,
          closingKm: 0,
          rate: 20.27,
          tollEnabled: false,
          tollAmount: 0,
        });
        const reindexedSourceTrips = updatedSourceTrips.map((t, idx) => ({ ...t, id: idx + 1 }));
        const nextSourceVis = currentBill.visibleTrips - 1;
        const nextSourceActive = currentBill.activeTrip > tripToMove.tripIndex + 1
          ? currentBill.activeTrip - 1
          : currentBill.activeTrip;

        updatedSourceBill = {
          ...currentBill,
          visibleTrips: nextSourceVis,
          activeTrip: Math.min(Math.max(1, nextSourceActive), nextSourceVis),
          trips: reindexedSourceTrips,
          updatedAt: new Date().toISOString(),
        };
      } else {
        const updatedSourceTrips = [...currentBill.trips];
        updatedSourceTrips[0] = {
          id: 1,
          enabled: true,
          date: formatDateToDDMMYYYY(new Date()),
          dcNo: '',
          particulars: '',
          itemName: '',
          itemQuantity: '',
          driverId: '',
          driverName: '',
          route: '',
          startingKm: 0,
          closingKm: 0,
          rate: 20.27,
          tollEnabled: false,
          tollAmount: 0,
        };
        updatedSourceBill = {
          ...currentBill,
          visibleTrips: 1,
          activeTrip: 1,
          trips: updatedSourceTrips,
          updatedAt: new Date().toISOString(),
        };
      }

      await saveBillAsync(updatedTargetBill, true);

      if (updatedSourceBill.billNumber) {
        await saveBillAsync(updatedSourceBill, true);
      }
      setCurrentBill(updatedSourceBill);

      setTripToMove(null);
      setMoveFeedbackToast({
        message: `Trip ${tripToMove.tripIndex + 1} successfully moved to Invoice #${updatedTargetBill.billNumber}!`,
        billNumber: String(updatedTargetBill.billNumber),
      });
      setTimeout(() => setMoveFeedbackToast(null), 6000);

      if (switchAfterMove) {
        openEditor(updatedTargetBill);
      }
    } catch (err) {
      console.error('Error moving trip to existing invoice:', err);
      alert('An error occurred while moving the trip. Please try again.');
    } finally {
      setMoveSubmitting(false);
    }
  };

  const handleMoveTripToNewConfirm = async () => {
    if (!tripToMoveToNew) return;
    const cleanBillNo = newBillNumberInput.trim();
    if (!cleanBillNo) {
      setNewBillError('Please enter a valid bill number.');
      return;
    }
    if (bills.some((b) => String(b.billNumber) === cleanBillNo)) {
      setNewBillError(`Invoice #${cleanBillNo} already exists. Please choose a different number.`);
      return;
    }

    setMoveSubmitting(true);
    try {
      const movingTrip = { ...tripToMoveToNew.trip };
      const presetObj = CONSIGNEE_PRESETS.find((p) => p.id === newBillConsigneePreset) || CONSIGNEE_PRESETS[0];

      const newBill: BillData = {
        billNumber: cleanBillNo,
        date: newBillDateInput || formatDateToDDMMYYYY(new Date()),
        vehicleNumber: newBillVehicleInput || currentBill.vehicleNumber || (availableVehicles[0]?.registrationNumber ?? ''),
        consigneePreset: presetObj.id,
        consigneeName: presetObj.name,
        consigneeAddress: presetObj.address,
        consigneeGst: presetObj.gst,
        consigneeOverride: false,
        activeTrip: 1,
        visibleTrips: 1,
        trips: [
          {
            ...movingTrip,
            id: 1,
            enabled: true,
          },
          { id: 2, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 20.27, tollEnabled: false, tollAmount: 0 },
          { id: 3, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 20.27, tollEnabled: false, tollAmount: 0 },
          { id: 4, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 20.27, tollEnabled: false, tollAmount: 0 },
          { id: 5, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 20.27, tollEnabled: false, tollAmount: 0 },
          { id: 6, enabled: true, date: '', dcNo: '', particulars: '', itemName: '', itemQuantity: '', driverId: '', driverName: '', route: '', startingKm: 0, closingKm: 0, rate: 20.27, tollEnabled: false, tollAmount: 0 },
        ],
        keralaRtoEnabled: false,
        keralaRtoMultiplier: 0,
        keralaRtoAmount: 0,
        dieselAvgRate: 0,
        rupeesInWordsMode: 'auto',
        rupeesInWordsText: '',
        status: 'unpaid',
        locked: false,
        updatedAt: new Date().toISOString(),
      };

      // Update current (source) bill
      let updatedSourceBill: BillData;
      if (currentBill.visibleTrips > 1) {
        const sourceIdx = tripToMoveToNew.tripIndex;
        const updatedSourceTrips = [...currentBill.trips];
        updatedSourceTrips.splice(sourceIdx, 1);
        updatedSourceTrips.push({
          id: 6,
          enabled: true,
          date: '',
          dcNo: '',
          particulars: '',
          itemName: '',
          itemQuantity: '',
          driverId: '',
          driverName: '',
          route: '',
          startingKm: 0,
          closingKm: 0,
          rate: 20.27,
          tollEnabled: false,
          tollAmount: 0,
        });
        const reindexedSourceTrips = updatedSourceTrips.map((t, idx) => ({ ...t, id: idx + 1 }));
        const nextSourceVis = currentBill.visibleTrips - 1;
        const nextSourceActive = currentBill.activeTrip > tripToMoveToNew.tripIndex + 1
          ? currentBill.activeTrip - 1
          : currentBill.activeTrip;

        updatedSourceBill = {
          ...currentBill,
          visibleTrips: nextSourceVis,
          activeTrip: Math.min(Math.max(1, nextSourceActive), nextSourceVis),
          trips: reindexedSourceTrips,
          updatedAt: new Date().toISOString(),
        };
      } else {
        const updatedSourceTrips = [...currentBill.trips];
        updatedSourceTrips[0] = {
          id: 1,
          enabled: true,
          date: formatDateToDDMMYYYY(new Date()),
          dcNo: '',
          particulars: '',
          itemName: '',
          itemQuantity: '',
          driverId: '',
          driverName: '',
          route: '',
          startingKm: 0,
          closingKm: 0,
          rate: 20.27,
          tollEnabled: false,
          tollAmount: 0,
        };
        updatedSourceBill = {
          ...currentBill,
          visibleTrips: 1,
          activeTrip: 1,
          trips: updatedSourceTrips,
          updatedAt: new Date().toISOString(),
        };
      }

      await saveBillAsync(newBill, true);

      if (updatedSourceBill.billNumber) {
        await saveBillAsync(updatedSourceBill, true);
      }
      setCurrentBill(updatedSourceBill);

      setTripToMoveToNew(null);
      setMoveFeedbackToast({
        message: `New Invoice #${newBill.billNumber} created with Trip 1!`,
        billNumber: String(newBill.billNumber),
      });
      setTimeout(() => setMoveFeedbackToast(null), 6000);

      openEditor(newBill);
    } catch (err) {
      console.error('Error creating new invoice from trip:', err);
      alert('An error occurred while creating the new invoice.');
    } finally {
      setMoveSubmitting(false);
    }
  };

  // Save to Supabase (direct match with reference saveBillToFirestore)
  const handleSaveBill = () => {
    saveBillAsync(currentBillRef.current, false);
  };

  const handlePrint = (billToPrint?: BillData | React.MouseEvent) => {
    if (isPrintingRef.current) return;
    isPrintingRef.current = true;

    const isBill = billToPrint && 'billNumber' in billToPrint;
    const target = isBill ? (billToPrint as BillData) : currentBill;
    if (isBill) {
      setCurrentBill(billToPrint as BillData);
    }
    if (view !== 'editor') {
      setView('editor');
    }

    // Safety unlock in case browser never fires afterprint
    const safetyUnlockTimer = setTimeout(() => {
      isPrintingRef.current = false;
    }, 3000);

    const startPrintWithPreview = (previewEl: HTMLElement) => {
      try {
        // Remove any previous print frame
        const existingFrame = document.getElementById('aus_invoice_print_frame');
        if (existingFrame) {
          try {
            existingFrame.remove();
          } catch {}
        }

        const printFrame = document.createElement('iframe');
        printFrame.id = 'aus_invoice_print_frame';
        // Keep real A4 dimensions off-screen so browsers never suppress print() on 0x0 hidden frames
        printFrame.style.position = 'fixed';
        printFrame.style.left = '-9999px';
        printFrame.style.top = '0';
        printFrame.style.width = '210mm';
        printFrame.style.height = '297mm';
        printFrame.style.border = 'none';
        printFrame.style.opacity = '0';
        printFrame.style.pointerEvents = 'none';
        document.body.appendChild(printFrame);

        const frameWin = printFrame.contentWindow;
        const frameDoc = frameWin?.document;
        if (!frameWin || !frameDoc) {
          clearTimeout(safetyUnlockTimer);
          isPrintingRef.current = false;
          window.print();
          return;
        }

        const styleTags = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
          .map((el) => el.outerHTML)
          .join('\n');

        frameDoc.open();
        frameDoc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Freight Bill - ${target.billNumber}</title>
    ${styleTags}
    <style>
      @page {
        size: A4 portrait;
        margin: 0 !important;
      }
      *, *::before, *::after {
        box-sizing: border-box !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        width: 210mm !important;
        height: 297mm !important;
        max-height: 297mm !important;
        overflow: hidden !important;
        font-family: Arial, Helvetica, sans-serif !important;
      }
      .a4-page {
        width: 210mm !important;
        height: 297mm !important;
        min-height: 297mm !important;
        max-height: 297mm !important;
        margin: 0 !important;
        padding: 12mm !important;
        box-sizing: border-box !important;
        box-shadow: none !important;
        border: none !important;
        background: #ffffff !important;
        color: #000000 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
        overflow: hidden !important;
        page-break-inside: avoid !important;
        page-break-after: avoid !important;
        break-inside: avoid !important;
        break-after: avoid !important;
        transform: none !important;
      }
      .no-print {
        display: none !important;
      }
      table {
        border-collapse: collapse !important;
      }
      th, td {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .a4-page img[alt="watermark"] {
        opacity: 0.18 !important;
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; background: #ffffff; color: #000000;">
    ${previewEl.outerHTML}
  </body>
</html>`);
        frameDoc.close();

        let hasTriggeredPrint = false;
        let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

        const cleanupAfterPrint = () => {
          clearTimeout(safetyUnlockTimer);
          isPrintingRef.current = false;
        };
        frameWin.addEventListener('afterprint', cleanupAfterPrint, { once: true });

        const doPrint = () => {
          if (hasTriggeredPrint) return;
          hasTriggeredPrint = true;
          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }

          setTimeout(() => {
            try {
              frameWin.focus();
              frameWin.print();
            } catch {
              window.print();
            } finally {
              // Unlock shortly after print() returns so rapid retries work even if afterprint doesn't fire
              setTimeout(() => {
                clearTimeout(safetyUnlockTimer);
                isPrintingRef.current = false;
              }, 400);
            }
          }, 80);
        };

        const imgs = Array.from(frameDoc.images);
        if (imgs.length === 0) {
          doPrint();
        } else {
          let loaded = 0;
          const onImgSettled = () => {
            loaded++;
            if (loaded >= imgs.length) doPrint();
          };
          imgs.forEach((img) => {
            if (img.complete) {
              onImgSettled();
            } else {
              img.addEventListener('load', onImgSettled, { once: true });
              img.addEventListener('error', onImgSettled, { once: true });
            }
          });
          fallbackTimer = setTimeout(() => {
            if (!hasTriggeredPrint) doPrint();
          }, 600);
        }
      } catch {
        clearTimeout(safetyUnlockTimer);
        isPrintingRef.current = false;
        window.print();
      }
    };

    // Wait until #previewContent is mounted in the DOM (handles switching from list view to editor view reliably)
    const startedAt = Date.now();
    const waitForPreview = () => {
      const previewEl = document.getElementById('previewContent');
      if (previewEl) {
        startPrintWithPreview(previewEl);
        return;
      }
      if (Date.now() - startedAt < 1200) {
        requestAnimationFrame(waitForPreview);
      } else {
        clearTimeout(safetyUnlockTimer);
        isPrintingRef.current = false;
        window.print();
      }
    };

    setTimeout(waitForPreview, isBill || view !== 'editor' ? 80 : 0);
  };

  // Toggle single bill selection
  const toggleBillSelection = (billNumber: string | number) => {
    const key = String(billNumber);
    setSelectedBillNumbers((prev) =>
      prev.includes(key) ? prev.filter((n) => n !== key) : [...prev, key]
    );
  };

  // Default bulk selection presets
  const selectBillsByPreset = (preset: 'all_filtered' | 'this_month' | '15days' | 'unpaid' | 'paid' | 'clear') => {
    if (preset === 'clear') {
      setSelectedBillNumbers([]);
      return;
    }
    if (preset === 'all_filtered') {
      setSelectedBillNumbers(filteredBills.map((b) => String(b.billNumber)));
      return;
    }
    if (preset === 'unpaid') {
      setSelectedBillNumbers(filteredBills.filter((b) => b.status !== 'paid').map((b) => String(b.billNumber)));
      return;
    }
    if (preset === 'paid') {
      setSelectedBillNumbers(filteredBills.filter((b) => b.status === 'paid').map((b) => String(b.billNumber)));
      return;
    }
    if (preset === 'this_month') {
      const now = new Date();
      const targetMonth = `${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
      setSelectedBillNumbers(
        filteredBills
          .filter((b) => {
            const parts = (b.date || '').split('-');
            return parts.length === 3 && `${parts[1]}-${parts[2]}` === targetMonth;
          })
          .map((b) => String(b.billNumber))
      );
      return;
    }
    if (preset === '15days') {
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      const start = new Date(today);
      start.setDate(start.getDate() - 14);
      start.setHours(0, 0, 0, 0);
      setSelectedBillNumbers(
        filteredBills
          .filter((b) => {
            const ts = parseDateToTimestamp(b.date);
            return ts > 0 && ts >= start.getTime() && ts <= today.getTime();
          })
          .map((b) => String(b.billNumber))
      );
    }
  };

  // Select bills by custom From / To date range
  const selectBillsByCustomDateRange = () => {
    const fromTs = bulkSelectFromDate ? parseDateToTimestamp(bulkSelectFromDate) : 0;
    const toTsRaw = bulkSelectToDate ? parseDateToTimestamp(bulkSelectToDate) : 0;
    const toTs = toTsRaw ? toTsRaw + (24 * 60 * 60 * 1000 - 1) : 0;

    if (!fromTs && !toTs) return;

    const matched = bills.filter((b) => {
      const ts = parseDateToTimestamp(b.date);
      if (!ts) return false;
      if (fromTs && ts < fromTs) return false;
      if (toTs && ts > toTs) return false;
      return true;
    });

    setSelectedBillNumbers(matched.map((b) => String(b.billNumber)));
  };

  // Export 1 selected bill directly as PDF, or >1 selected bills as a ZIP of PDFs
  const handleDownloadSelectedBills = async () => {
    if (isBulkExporting) return;
    const targets = bills.filter((b) => selectedBillNumbers.includes(String(b.billNumber)));
    if (targets.length === 0) return;

    setIsBulkExporting(true);
    setBulkExportProgress({ current: 0, total: targets.length });

    const waitForFramesAndImages = async (container: HTMLElement) => {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      const imgs = Array.from(container.querySelectorAll('img'));
      await Promise.all(
        imgs.map(
          (img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  const timer = setTimeout(res, 1500);
                  img.addEventListener('load', () => { clearTimeout(timer); res(); }, { once: true });
                  img.addEventListener('error', () => { clearTimeout(timer); res(); }, { once: true });
                })
        )
      );
    };

    try {
      const generated: { fileName: string; pdf: jsPDF }[] = [];

      for (let i = 0; i < targets.length; i++) {
        const bill = targets[i];
        setBulkExportProgress({ current: i + 1, total: targets.length });
        setBulkExportBill(bill);

        // Allow React to mount/update off-screen A4 sheet
        await new Promise<void>((resolve) => setTimeout(resolve, 60));

        const node = bulkExportRef.current?.querySelector('.a4-page') as HTMLElement | null;
        if (!node) continue;

        await waitForFramesAndImages(node);

        const commonCaptureOpts = {
          pixelRatio: pdfQuality === 'highest' ? 2 : 1.75,
          backgroundColor: '#ffffff',
          cacheBust: true,
          width: node.offsetWidth,
          height: node.offsetHeight,
          style: {
            boxShadow: 'none',
            border: 'none',
            margin: '0',
            transform: 'none',
          },
        };

        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
        });

        if (pdfQuality === 'highest') {
          const dataUrl = await toPng(node, commonCaptureOpts);
          pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297);
        } else {
          const dataUrl = await toJpeg(node, { ...commonCaptureOpts, quality: 0.85 });
          pdf.addImage(dataUrl, 'JPEG', 0, 0, 210, 297, undefined, 'MEDIUM');
        }

        const safeNo = String(bill.billNumber || 'Unknown').replace(/[\\/:*?"<>|]/g, '-').trim();
        const safeVehicle = String(bill.vehicleNumber || '').replace(/[\\/:*?"<>|]/g, '-').trim();
        const fileName = safeVehicle
          ? `Invoice Number - ${safeNo} - ${safeVehicle}.pdf`
          : `Invoice Number - ${safeNo}.pdf`;
        generated.push({ fileName, pdf });
      }

      if (generated.length === 1) {
        generated[0].pdf.save(generated[0].fileName);
      } else if (generated.length > 1) {
        const zip = new JSZip();
        for (const item of generated) {
          zip.file(item.fileName, item.pdf.output('arraybuffer'));
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = url;
        const todayTag = new Date().toISOString().split('T')[0];
        a.download = `AUS_Invoices_${generated.length}_Bills_${todayTag}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error exporting selected invoices:', err);
      alert('Failed to generate invoice PDF/ZIP. Please try again.');
    } finally {
      setBulkExportBill(null);
      setIsBulkExporting(false);
      setBulkExportProgress(null);
    }
  };

  // Keyboard shortcut Ctrl+P / Cmd+P in editor view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (view === 'editor') {
          e.preventDefault();
          handlePrint();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, currentBill]);

  // Helper active trip calculations
  const activeRunningKm = Math.max(0, activeTrip.closingKm - activeTrip.startingKm);
  const activeAmount = activeRunningKm * activeTrip.rate;

  // Shared A4 Freight Bill Renderer (used by both Live Preview and Bulk PDF/ZIP Export)
  const renderA4BillSheet = (billData: BillData, idAttr?: string) => {
    const billNetTotal = calculateBillTotal(billData);
    return (
      <div className="a4-page text-[11px] leading-snug" id={idAttr}>
        {/* Watermark (direct match from reference-repo/assets/js/invoice.js line 915-917) */}
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden"
          style={{ zIndex: 0 }}
        >
          <img
            alt="watermark"
            className="w-[100%] max-w-none opacity-[0.16] object-contain grayscale pointer-events-none select-none"
            src="/images/watermark.png"
          />
        </div>

        {/* 1. Religious Chants Banner */}
        <div className="w-full flex items-center justify-between pb-1 relative shrink-0" style={{ zIndex: 10 }}>
          <span className="text-[8px] font-bold text-black uppercase tracking-wider">
            SRI PERIYASAMY THUNAI
          </span>
          <img alt="icon" className="w-4 h-4 object-contain opacity-95" src="/images/swastika.png" />
          <span className="text-[8px] font-bold text-black uppercase tracking-wider">
            SRI PERIYAKALIAMMAN THUNAI
          </span>
        </div>

        {/* 2. Header: Company Info & Freight Bill Box */}
        <div
          className="invoice-header flex justify-between items-start pb-3 border-b-2 border-black relative mb-3"
          style={{ zIndex: 10, flexShrink: 0 }}
        >
          <div className="flex-1 pr-4">
            <h1 className="text-2xl font-black tracking-tight uppercase mb-1 text-black">
              A U S TRANSPORT
            </h1>
            <div className="text-[9px] text-gray-800 space-y-0.5 font-medium leading-tight">
              <p>No. 1/2 PERIYAR NAGAR, MEENACHIPURAM, KOLINJIWADI (PO),</p>
              <p>DHARAPURAM - 638673. TIRUPPUR (DT), TAMILNADU. STATE CODE - 33</p>
            </div>
          </div>
          <div className="text-right flex flex-col items-end gap-1 shrink-0">
            <div className="border-2 border-black px-3 py-1 font-black uppercase tracking-wider text-[10px] mb-1 text-black bg-white">
              FREIGHT BILL
            </div>
            <div className="bill-details-grid text-[9px] leading-tight">
              <div className="detail-row">
                <span className="detail-label font-bold text-black">PAN NO:</span>
                <span className="detail-value font-bold text-black">ASEPA4112B</span>
              </div>
              <div className="detail-row">
                <span className="detail-label font-bold text-black">GST NO:</span>
                <span className="detail-value font-bold text-black">33ASEPA4112B1ZU</span>
              </div>
              <div className="detail-row">
                <span className="detail-label font-bold text-black">EMAIL ID:</span>
                <span className="detail-value font-bold text-black">austransportdpm@gmail.com</span>
              </div>
              <div className="detail-row">
                <span className="detail-label font-bold text-black">CONTACT:</span>
                <span className="detail-value font-bold text-black">+91 9486773152, +91 8453335911</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Logistics Details: 3 Columns */}
        <div
          className="grid grid-cols-3 border-b-2 pb-3 gap-6 border-black relative mb-2.5"
          style={{ zIndex: 10, flexShrink: 0 }}
        >
          <div>
            <span className="block text-[8px] font-bold text-black uppercase tracking-wider mb-1">
              BILL DETAILS
            </span>
            <div className="bill-details-grid text-[9px] leading-tight">
              <div className="detail-row">
                <span className="detail-label font-bold text-black">Bill No:</span>
                <span className="detail-value font-bold text-black">{billData.billNumber}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label font-bold text-black">Date:</span>
                <span className="detail-value font-bold text-black">{billData.date}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label font-bold text-black">Vehicle No:</span>
                <span className="detail-value font-bold uppercase text-black">
                  {billData.vehicleNumber}
                </span>
              </div>
            </div>
          </div>
          <div>
            <span className="block text-[8px] font-bold text-black uppercase tracking-wider mb-1">
              CONSIGNOR (FROM)
            </span>
            <div className="flex flex-col gap-1 leading-[1.3]">
              <p className="m-0 font-bold uppercase leading-[1.3] text-black text-[10px]">
                VENKATESHWARA HATCHERIES PVT LTD.
              </p>
              <p className="m-0 text-[9px] text-gray-800 uppercase leading-[1.3] font-medium">
                NELLAKOTTAI HATCHERIES, DINDUGUL DT. TN.
              </p>
              <p className="m-0 text-[9px] font-bold leading-[1.3] text-black">
                GST: 33AAACV7247H1ZB
              </p>
            </div>
          </div>
          <div>
            <span className="block text-[8px] font-bold text-black uppercase tracking-wider mb-1">
              CONSIGNEE (TO)
            </span>
            <div className="flex flex-col gap-1 leading-[1.3]">
              <p className="m-0 font-bold uppercase leading-[1.3] text-black text-[10px]">
                {billData.consigneeName || 'VENKATESHWARA HATCHERIES PVT LTD.'}
              </p>
              <p className="m-0 text-[9px] text-gray-800 uppercase leading-[1.3] font-medium">
                {billData.consigneeAddress || 'BROILER BRANCH, TN, KA, AP & KL'}
              </p>
              <p className="m-0 text-[9px] font-bold leading-[1.3] text-black">
                {billData.consigneeGst
                  ? (billData.consigneeGst.startsWith('GST:') ? billData.consigneeGst : `GST: ${billData.consigneeGst}`)
                  : 'GST: 33AAACV7247H1ZB (Nilakkottai)'}
              </p>
            </div>
          </div>
        </div>

        {/* 4. Main Trips Table */}
        <div
          className="relative"
          style={{ zIndex: 10, flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
        >
          <table
            className="w-full text-left table-fixed"
            style={{ borderCollapse: 'collapse', tableLayout: 'fixed' }}
          >
            <colgroup>
              <col style={{ width: '12%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '11%' }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '12%' }}
                >
                  DATE
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '10%' }}
                >
                  DC NO
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black"
                  style={{ width: '22%' }}
                >
                  PARTICULARS / ROUTE
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '13%' }}
                >
                  STARTING KM
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '13%' }}
                >
                  CLOSING KM
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '10%' }}
                >
                  RUNNING KM
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '9%' }}
                >
                  RATE
                </th>
                <th
                  className="border border-black p-1 text-[8px] font-bold uppercase tracking-wider text-center bg-white text-black whitespace-nowrap"
                  style={{ width: '11%' }}
                >
                  AMOUNT (₹)
                </th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {billData.trips.slice(0, billData.visibleTrips).map((trip) => {
                const runningKm = trip.closingKm - trip.startingKm;
                const amount = runningKm * trip.rate;
                const isTollActive = Boolean(trip.tollEnabled && Number(trip.tollAmount) > 0);

                return (
                  <React.Fragment key={trip.id}>
                    <tr
                      style={{
                        height: '58px',
                        backgroundColor: 'transparent',
                      }}
                    >
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 font-medium text-center">{trip.date}</td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 font-medium text-slate-900 text-[10px] font-mono text-center">
                        {trip.dcNo}
                      </td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5">
                        <div className="font-bold uppercase text-black leading-tight text-[10px]">
                          {trip.particulars}
                        </div>
                        {trip.route ? (
                          <div className="italic text-[9px] text-gray-700 mt-1 leading-snug break-words max-w-[200px]">
                            {trip.route}
                          </div>
                        ) : null}
                      </td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 text-right font-mono">
                        {trip.startingKm}
                      </td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 text-right font-mono">
                        {trip.closingKm}
                      </td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 text-right font-bold text-black">
                        {runningKm}
                      </td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 text-right font-bold text-slate-900">
                        {trip.rate.toFixed(2)}
                      </td>
                      <td className="p-1.5 align-top pt-1.5 pb-2.5 text-right font-bold text-black">
                        {amount.toLocaleString('en-IN', {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        })}
                      </td>
                    </tr>

                    <tr
                      className="border-t border-b border-[#e5e7eb]"
                      style={{
                        height: '24px',
                        backgroundColor: 'transparent',
                        borderTop: '1px solid #e5e7eb',
                        borderBottom: '1px solid #e5e7eb',
                      }}
                    >
                      <td
                        className={`p-1.5 text-right text-[8px] uppercase tracking-wider ${
                          isTollActive
                            ? 'font-bold text-slate-700'
                            : 'font-medium text-gray-400'
                        }`}
                        style={{
                          borderTop: '1px solid #e5e7eb',
                          borderBottom: '1px solid #e5e7eb',
                          color: isTollActive ? '#334155' : '#9ca3af',
                        }}
                        colSpan={7}
                      >
                        TOLL GATE EXPENSE
                      </td>
                      <td
                        className={`p-1.5 text-right text-[10px] font-mono ${
                          isTollActive ? 'font-bold text-black' : 'font-normal text-gray-400'
                        }`}
                        style={{
                          borderTop: '1px solid #e5e7eb',
                          borderBottom: '1px solid #e5e7eb',
                          color: isTollActive ? '#000000' : '#9ca3af',
                        }}
                      >
                        {isTollActive
                          ? Number(trip.tollAmount).toLocaleString('en-IN')
                          : '0'}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 5. Additional Expense Rows */}
        <div className="relative" style={{ zIndex: 10, flexShrink: 0, marginTop: '0.5rem' }}>
          <table className="w-full text-left table-fixed" style={{ borderCollapse: 'collapse' }}>
            <tbody className="text-[10px]">
              {billData.keralaRtoEnabled && billData.keralaRtoMultiplier > 0 && (
                <tr
                  className="border-t border-b border-[#e5e7eb]"
                  style={{
                    height: '22px',
                    backgroundColor: 'transparent',
                    borderTop: '1px solid #e5e7eb',
                    borderBottom: '1px solid #e5e7eb',
                  }}
                >
                  <td
                    className="p-1 text-right text-[8px] uppercase tracking-wider text-slate-700"
                    style={{
                      borderTop: '1px solid #e5e7eb',
                      borderBottom: '1px solid #e5e7eb',
                    }}
                    colSpan={7}
                  >
                    KERALA RTO CHECKPOST EXPENSE ({billData.keralaRtoMultiplier} TRIPS @ ₹{billData.keralaRtoAmount})
                  </td>
                  <td
                    className="p-1 text-right font-bold text-[10px] font-mono text-black"
                    style={{
                      borderTop: '1px solid #e5e7eb',
                      borderBottom: '1px solid #e5e7eb',
                    }}
                  >
                    {(billData.keralaRtoMultiplier * billData.keralaRtoAmount).toLocaleString('en-IN')}
                  </td>
                </tr>
              )}

              <tr
                className="border-t border-b border-[#e5e7eb]"
                style={{
                  height: '22px',
                  borderTop: '1px solid #e5e7eb',
                  borderBottom: '1px solid #e5e7eb',
                }}
              >
                <td
                  className="p-1 text-right text-[8px] uppercase tracking-wider text-slate-800"
                  style={{
                    borderTop: '1px solid #e5e7eb',
                    borderBottom: '1px solid #e5e7eb',
                  }}
                  colSpan={7}
                >
                  DIESEL AVG RATE
                </td>
                <td
                  className="p-1 text-right font-bold text-[10px] font-mono uppercase tracking-tight text-black"
                  style={{
                    borderTop: '1px solid #e5e7eb',
                    borderBottom: '1px solid #e5e7eb',
                  }}
                >
                  ₹ {billData.dieselAvgRate ? billData.dieselAvgRate.toFixed(2) : '0.00'}
                </td>
              </tr>
              <tr style={{ height: '18px' }}>
                <td className="border-none" colSpan={8}></td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 6. Bottom Summary: Words & Net Amount */}
        <div className="mt-auto pt-1 relative" style={{ zIndex: 10, flexShrink: 0 }}>
          <div className="flex justify-between items-end mb-4">
            <div className="w-1/2 space-y-2">
              <div className="border-l-2 border-black pl-3">
                <span className="block text-[7px] font-bold uppercase tracking-wider mb-0.5 text-slate-700">
                  Rupees in words
                </span>
                <p className="font-bold italic uppercase leading-tight text-xs text-black">
                  {billData.rupeesInWordsText}
                </p>
              </div>
            </div>
            <div className="w-1/4 border-2 border-black px-2.5 py-1.5 text-right bg-white">
              <span className="block text-[8px] font-bold uppercase tracking-wider text-slate-700">
                Net Payable Amount
              </span>
              <span className="text-base font-black text-black">
                ₹{' '}
                {billNetTotal.toLocaleString('en-IN', {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </span>
            </div>
          </div>

          {/* 7. Bank Remittance Details & Signature Footer */}
          <div className="invoice-footer border-t-2 border-black flex justify-between items-end pt-2">
            <div className="text-[8px] text-gray-500 uppercase leading-relaxed">
              <div className="flex flex-col gap-1">
                <span className="block text-[8px] font-bold uppercase tracking-widest mb-1 text-black">
                  Bank Remittance Details
                </span>
                <div className="p-3 border-black border-l-2">
                  <p className="font-black uppercase text-[12px] mb-1 text-black">
                    HDFC BANK - DHARAPURAM
                  </p>
                  <div className="grid grid-cols-[auto,1fr] gap-x-3 text-[10px] relative text-black" style={{ zIndex: 10 }}>
                    <span className="uppercase font-bold text-slate-700">A/c No:</span>
                    <span className="font-mono font-bold tracking-wider text-black">
                      50200051395768
                    </span>
                    <span className="uppercase font-bold text-slate-700">IFSC Code:</span>
                    <span className="font-mono font-bold tracking-wider text-black">
                      HDFC0002786
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-center">
              <div className="mb-2 flex items-end justify-center h-6">
                <div className="w-48 border-b border-gray-400"></div>
              </div>
              <p className="font-black uppercase text-[11px] text-black">For A U S Transport</p>
              <p className="text-[8px] text-slate-700 uppercase tracking-widest mt-1 font-bold">
                Authorized Signatory / Proprietor
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full">
      {/* Strict CSS port from reference-repo/assets/css/dashboard.css & invoice.css */}
      <style jsx global>{`
        /* EXACT MEDIA PRINT RULE: Guaranteed single page A4 output matching reference */
        @media print {
          @page {
            size: A4 portrait;
            margin: 0 !important;
          }
          *, *::before, *::after {
            box-sizing: border-box !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            overflow: hidden !important;
          }
          .no-print, aside, nav, button {
            display: none !important;
          }
          .form-panel, .split-container > div:not(.preview-panel) {
            display: none !important;
          }
          .split-container {
            display: block !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            background: white !important;
          }
          .preview-panel {
            display: block !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            background: white !important;
          }
          .preview-scale-wrapper {
            display: block !important;
            transform: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            min-width: 0 !important;
            max-width: none !important;
            height: auto !important;
          }
          .preview-scale-wrapper > div {
            display: block !important;
            transform: none !important;
            position: static !important;
            width: 100% !important;
            min-width: 0 !important;
            height: auto !important;
          }
          .a4-page {
            width: 210mm !important;
            height: 297mm !important;
            min-height: 297mm !important;
            max-height: 297mm !important;
            margin: 0 auto !important;
            padding: 12mm !important;
            box-sizing: border-box !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
            color: #000000 !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            overflow: hidden !important;
            page-break-inside: avoid !important;
            page-break-after: avoid !important;
            break-inside: avoid !important;
            break-after: avoid !important;
            transform: none !important;
          }
          .a4-page img[alt="watermark"] {
            opacity: 0.18 !important;
          }
        }

        /* EXACT A4 PAGE FROM REFERENCE REPO */
        .a4-page {
          width: 210mm;
          height: 297mm;
          min-height: 297mm;
          max-height: 297mm;
          background: white;
          color: black;
          margin: 0 auto;
          padding: 12mm;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);
          position: relative;
          border: 1px solid #e5e7eb;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
        }

        /* Split container with elastic resizer: Left scrollable, Right fixed */
        .split-container {
          display: flex;
          height: calc(100dvh - 108px);
          max-height: calc(100dvh - 108px);
          min-height: 560px;
          width: 100%;
          position: relative;
          overflow: hidden;
          border: 1px solid #e5e7eb;
          border-radius: 0.75rem;
          background: #f9fafb;
        }
        .form-panel {
          height: 100%;
          max-height: 100%;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 1.25rem;
          background: #f9fafb;
          border-right: 1px solid #e5e7eb;
          box-sizing: border-box;
          scrollbar-width: thin;
          overscroll-behavior: contain;
        }
        .preview-panel {
          height: 100%;
          max-height: 100%;
          position: sticky;
          top: 0;
          overflow-y: auto;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          padding: 1rem 1rem 3rem 1rem;
          background: #f3f4f6;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          box-sizing: border-box;
          scrollbar-width: thin;
          overscroll-behavior: contain;
        }

        /* Sleek scrollbars for independent panel scrolling */
        .form-panel::-webkit-scrollbar,
        .preview-panel::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .form-panel::-webkit-scrollbar-track,
        .preview-panel::-webkit-scrollbar-track {
          background: transparent;
        }
        .form-panel::-webkit-scrollbar-thumb,
        .preview-panel::-webkit-scrollbar-thumb {
          background: rgba(156, 163, 175, 0.5);
          border-radius: 9999px;
        }
        .form-panel::-webkit-scrollbar-thumb:hover,
        .preview-panel::-webkit-scrollbar-thumb:hover {
          background: rgba(107, 114, 128, 0.8);
        }

        @media (max-width: 1024px) {
          .split-container {
            display: block !important;
            height: calc(100dvh - 132px) !important;
            max-height: calc(100dvh - 132px) !important;
            min-height: 420px !important;
            overflow: hidden !important;
            border: none !important;
            background: transparent !important;
          }
          .form-panel {
            width: 100% !important;
            max-width: 100% !important;
            flex: none !important;
            height: 100% !important;
            max-height: 100% !important;
            overflow-y: auto !important;
            overflow-x: hidden !important;
            border-right: none !important;
            padding: 0.5rem 0.25rem 1.5rem 0.25rem !important;
            background: transparent !important;
            -webkit-overflow-scrolling: touch !important;
            box-sizing: border-box !important;
          }
          .preview-panel {
            width: 100% !important;
            max-width: 100% !important;
            flex: none !important;
            height: 100% !important;
            max-height: 100% !important;
            overflow-y: auto !important;
            overflow-x: auto !important;
            border: none !important;
            padding: 0.5rem 0.25rem 1.5rem 0.25rem !important;
            background: transparent !important;
            -webkit-overflow-scrolling: touch !important;
            box-sizing: border-box !important;
          }
          .preview-scale-wrapper {
            max-width: 100% !important;
          }
        }

        /* Form sections from reference repo */
        .form-section {
          background: white;
          border: 1px solid #e5e7eb;
          border-radius: 0.5rem;
          padding: 1rem;
          margin-bottom: 1rem;
        }
        .form-section h3 {
          font-weight: 700;
          font-size: 0.875rem;
          margin-bottom: 0.75rem;
          color: #1f2937;
        }
        .form-group {
          margin-bottom: 0.875rem;
        }
        .form-group label {
          display: block;
          font-size: 0.75rem;
          font-weight: 600;
          color: #374151;
          margin-bottom: 0.375rem;
          letter-spacing: 0.025em;
        }
        .form-group input,
        .form-group select,
        .form-group textarea,
        .form-panel input:not([type="checkbox"]):not([type="radio"]),
        .form-panel select,
        .form-panel textarea {
          width: 100%;
          padding: 0.625rem 0.875rem;
          background-color: #ffffff;
          border: 1px solid #d1d5db;
          border-radius: 0.75rem;
          font-size: 0.875rem;
          font-weight: 500;
          color: #111827;
          line-height: 1.25rem;
          font-family: inherit;
          box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.04);
          transition: border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out, background-color 0.15s ease-in-out;
        }
        .form-group input:hover,
        .form-group select:hover,
        .form-group textarea:hover,
        .form-panel input:hover:not([type="checkbox"]):not([type="radio"]),
        .form-panel select:hover,
        .form-panel textarea:hover {
          border-color: #9ca3af;
        }
        .form-group input:focus,
        .form-group select:focus,
        .form-group textarea:focus,
        .form-panel input:focus:not([type="checkbox"]):not([type="radio"]),
        .form-panel select:focus,
        .form-panel textarea:focus {
          outline: none;
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
          background-color: #ffffff;
        }
        .form-group select,
        .form-panel select {
          appearance: none;
          -webkit-appearance: none;
          -moz-appearance: none;
          cursor: pointer;
          padding-right: 2.5rem;
        }
        .dropdown-menu-dark {
          border-radius: 0.75rem;
          margin-top: 0.375rem;
          box-shadow: 0 12px 28px -4px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08);
          border: 1.5px solid #e2e8f0;
          background: rgba(255, 255, 255, 0.98);
          backdrop-filter: blur(8px);
          padding: 0.375rem;
        }
        .dropdown-item-dark {
          border-radius: 0.5rem;
          padding: 0.5rem 0.75rem;
          margin-bottom: 0.125rem;
          transition: background-color 0.12s ease;
        }

        /* Trips tabs from reference repo */
        .trips-tabs {
          display: flex;
          gap: 0.5rem;
          margin-bottom: 1.5rem;
          border-bottom: 2px solid #e5e7eb;
          flex-wrap: wrap;
        }
        .trip-tab {
          padding: 0.75rem 1rem;
          background: white;
          border: none;
          border-bottom: 3px solid transparent;
          cursor: pointer;
          font-size: 0.875rem;
          font-weight: 500;
          color: #6b7280;
          transition: all 0.2s ease;
          border-radius: 0.375rem 0.375rem 0 0;
        }
        .trip-tab:hover {
          background: #f9fafb;
          color: #374151;
        }
        .trip-tab.active {
          color: #1e40af;
          border-bottom-color: #3b82f6;
          background: white;
          font-weight: 600;
        }
        .trip-close-btn {
          background: #fee2e2;
          color: #dc2626;
          border: none;
          border-radius: 0.375rem;
          width: 1.75rem;
          height: 1.75rem;
          font-size: 1.25rem;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
          font-weight: bold;
        }
        .trip-close-btn:hover {
          background: #fca5a5;
          color: #991b1b;
        }
        .trip-add-btn {
          background: #dbeafe !important;
          color: #0369a1 !important;
          border-bottom: 3px solid transparent !important;
          padding: 0.75rem 0.5rem !important;
        }
        .trip-details {
          background: white;
          border: 1px solid #e5e7eb;
          border-radius: 0.5rem;
          padding: 1rem;
        }
        .trip-toggle {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          margin-bottom: 1rem;
          padding: 0.75rem;
          background: #f0f9ff;
          border-radius: 0.375rem;
        }

        /* Bill Details Grid Styling from reference repo */
        .bill-details-grid {
          display: grid;
          grid-template-columns: 100px 1fr;
          gap: 0.25rem 1.5rem;
          width: 100%;
          line-height: 1.3;
        }
        .bill-details-grid .detail-row {
          display: contents;
        }
        .bill-details-grid .detail-label {
          color: #24262b;
          font-size: inherit;
          font-weight: 600;
          white-space: nowrap;
          text-align: left;
        }
        .bill-details-grid .detail-value {
          color: #000000;
          font-weight: 700;
          text-align: left;
          line-height: 1.3;
        }
        .invoice-header .bill-details-grid,
        header .bill-details-grid {
          grid-template-columns: auto 1fr;
          gap: 0.25rem 1.5rem;
          line-height: 1.3;
        }
        .invoice-header .bill-details-grid .detail-label,
        header .bill-details-grid .detail-label {
          color: #24262b;
          font-weight: 500;
        }
        .invoice-header .bill-details-grid .detail-value,
        header .bill-details-grid .detail-value {
          color: #000000;
          font-weight: 700;
          line-height: 1.3;
        }

        /* DASHBOARD CARDS & GRIDS: Exact 3 columns filling 100% of container width smoothly */
        .bills-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1.5rem;
          align-items: stretch;
          width: 100%;
        }
        @media (max-width: 1024px) {
          .bills-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 640px) {
          .bills-grid {
            grid-template-columns: repeat(1, minmax(0, 1fr));
          }
        }
        .bill-card {
          background: white;
          border: 1px solid #e5e7eb;
          border-radius: 0.75rem;
          padding: 1.5rem;
          transition: all 0.2s ease;
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          height: 100%;
          width: 100%;
        }
        .bill-card:hover {
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.08);
          border-color: #bfdbfe;
        }
        .bill-card-header {
          display: flex;
          justify-content: space-between;
          align-items: start;
          margin-bottom: 1rem;
        }
        .bill-card-title {
          font-size: 1.125rem;
          font-weight: 600;
          color: #1f2937;
        }
        .bill-card-menu {
          background: none;
          border: none;
          color: #6b7280;
          font-size: 1.5rem;
          cursor: pointer;
          padding: 0;
          width: 2rem;
          height: 2rem;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 0.375rem;
          transition: all 0.15s ease;
        }
        .bill-card-menu:hover {
          background: #f3f4f6;
          color: #1f2937;
        }
        .bill-card-meta {
          display: grid;
          gap: 0.75rem;
          margin-bottom: 1rem;
        }
        .bill-card-meta-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.875rem;
        }
        .bill-card-meta-label {
          color: #6b7280;
          font-weight: 500;
        }
        .bill-card-meta-value {
          color: #1f2937;
          font-weight: 600;
        }
        .bill-payment-status {
          display: inline-block;
          padding: 0.375rem 0.75rem;
          border-radius: 9999px;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
          transition: all 0.2s ease;
        }
        .bill-payment-status:hover {
          transform: scale(1.05);
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
        }
        .bill-payment-status.status-paid {
          background: #d1fae5;
          color: #065f46;
        }
        .bill-payment-status.status-unpaid {
          background: #fee2e2;
          color: #7f1d1d;
        }
        .bill-card-footer {
          display: flex;
          gap: 0.75rem;
          padding-top: 1rem;
          border-top: 1px solid #e5e7eb;
        }
        .bill-card-btn {
          flex: 1;
          padding: 0.5rem;
          background: #f3f4f6;
          border: none;
          border-radius: 0.375rem;
          font-size: 0.75rem;
          font-weight: 600;
          color: #374151;
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.25rem;
        }
        .bill-card-btn:hover {
          background: #e5e7eb;
        }
        .bill-card-btn.primary {
          background: #3b82f6;
          color: white;
        }
        .bill-card-btn.primary:hover {
          background: #2563eb;
        }
        .bill-card-btn:disabled,
        .bill-card.bill-locked .bill-card-btn.primary,
        .context-menu-item:disabled,
        .cursor-not-allowed,
        button:disabled {
          cursor: not-allowed !important;
          pointer-events: auto !important;
        }
        .bill-card.bill-locked .bill-card-btn.primary:hover {
          background: #9ca3af !important;
          cursor: not-allowed !important;
        }

        /* Context Menu */
        .context-menu {
          position: absolute;
          right: 1.5rem;
          top: 3.5rem;
          background: white;
          border: 1px solid #e5e7eb;
          border-radius: 0.5rem;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
          z-index: 1000;
          min-width: 160px;
          padding: 0.25rem 0;
        }
        .context-menu-item {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          width: 100%;
          padding: 0.5rem 1rem;
          background: none;
          border: none;
          text-align: left;
          cursor: pointer;
          font-size: 0.8125rem;
          color: #374151;
          transition: all 0.15s ease;
        }
        .context-menu-item:hover {
          background: #f3f4f6;
        }

        /* Stats Bar */
        .stats-bar {
          background: white;
          padding: 1.25rem;
          border-radius: 0.5rem;
          border: 1px solid #e5e7eb;
        }
        .stat-card {
          padding: 1rem;
          background: #f9fafb;
          border-radius: 0.5rem;
          border: 1px solid #e5e7eb;
        }
        .stat-label {
          font-size: 0.75rem;
          font-weight: 600;
          color: #6b7280;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 0.25rem;
        }
        .stat-value {
          font-size: 1.5rem;
          font-weight: 800;
          color: #111827;
        }

        /* Filters Bar */
        .filters-bar {
          background: white;
          padding: 1rem 1.25rem;
          border-radius: 0.5rem;
          border: 1px solid #e5e7eb;
        }
        .view-btn {
          padding: 0.5rem 0.75rem;
          background: white;
          border: 1px solid #d1d5db;
          cursor: pointer;
          color: #6b7280;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .view-btn.active {
          background: #3b82f6;
          color: white;
          border-color: #3b82f6;
        }

        /* Table View */
        .bills-table {
          width: 100%;
          border-collapse: collapse;
          background: white;
          border: 1px solid #e5e7eb;
          border-radius: 0.5rem;
          overflow: hidden;
        }
        .bills-table th {
          background: #f9fafb;
          padding: clamp(0.55rem, 1.2vw, 0.75rem) clamp(0.65rem, 1.5vw, 1rem);
          font-size: clamp(0.625rem, 0.95vw, 0.75rem);
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #4b5563;
          border-bottom: 2px solid #e5e7eb;
          text-align: left;
          white-space: nowrap;
        }
        .bills-table td {
          padding: clamp(0.55rem, 1.2vw, 0.75rem) clamp(0.65rem, 1.5vw, 1rem);
          font-size: clamp(0.7rem, 1.1vw, 0.8125rem);
          color: #1f2937;
          border-bottom: 1px solid #e5e7eb;
          white-space: nowrap;
        }
        .bills-table tr:hover {
          background: #f9fafb;
        }

        /* Bill locked class */
        .bill-card.bill-locked {
          border-left: 4px solid #10b981;
          background: #f0fdf4;
        }

        /* Read-only input helper */
        .read-only-input {
          background-color: #f3f4f6 !important;
          color: #4b5563 !important;
          cursor: not-allowed;
        }

        /* =========================================================================
           DARK THEME SUPPORT (Comprehensive mode adaptation)
        ========================================================================= */
        :global(html.dark) .split-container {
          border-color: rgba(255, 255, 255, 0.1) !important;
          background: #09090b !important;
        }
        :global(html.dark) .form-panel {
          background: #09090b !important;
          border-right-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .preview-panel {
          background: #121214 !important;
        }
        :global(html.dark) .form-panel::-webkit-scrollbar-thumb,
        :global(html.dark) .preview-panel::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.2);
        }
        :global(html.dark) .a4-page {
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.08) !important;
        }
        :global(html.dark) .form-section {
          background: #18181b !important;
          border-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .form-section h3 {
          color: #f4f4f5 !important;
        }
        :global(html.dark) .form-group label {
          color: #94a3b8 !important;
        }
        :global(html.dark) .form-group input,
        :global(html.dark) .form-group select,
        :global(html.dark) .form-group textarea,
        :global(html.dark) .form-panel input:not([type="checkbox"]):not([type="radio"]),
        :global(html.dark) .form-panel select,
        :global(html.dark) .form-panel textarea {
          background-color: #18181b !important;
          border: 1px solid #27272a !important;
          color: #f4f4f5 !important;
          box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.4) !important;
        }
        :global(html.dark) .form-group input:hover,
        :global(html.dark) .form-group select:hover,
        :global(html.dark) .form-group textarea:hover,
        :global(html.dark) .form-panel input:hover:not([type="checkbox"]):not([type="radio"]),
        :global(html.dark) .form-panel select:hover,
        :global(html.dark) .form-panel textarea:hover {
          border-color: #3f3f46 !important;
        }
        :global(html.dark) .form-group input:focus,
        :global(html.dark) .form-group select:focus,
        :global(html.dark) .form-group textarea:focus,
        :global(html.dark) .form-panel input:focus:not([type="checkbox"]):not([type="radio"]),
        :global(html.dark) .form-panel select:focus,
        :global(html.dark) .form-panel textarea:focus {
          border-color: #3b82f6 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2) !important;
          background-color: #18181b !important;
        }
        :global(html.dark) .form-group select,
        :global(html.dark) .form-panel select {
          appearance: none;
          -webkit-appearance: none;
          -moz-appearance: none;
          cursor: pointer;
        }
        :global(html.dark) .read-only-input {
          background-color: #18181b !important;
          color: #71717a !important;
          border-color: #27272a !important;
        }
        :global(html.dark) .dropdown-menu-dark {
          background: rgba(18, 18, 20, 0.98) !important;
          border-color: #27272a !important;
          box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4) !important;
        }
        :global(html.dark) .trips-tabs {
          border-bottom-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .trip-tab {
          background: #18181b !important;
          color: #a1a1aa !important;
        }
        :global(html.dark) .trip-tab:hover {
          background: #27272a !important;
          color: #ffffff !important;
        }
        :global(html.dark) .trip-tab.active {
          background: #18181b !important;
          color: #ffffff !important;
          border-bottom-color: #ffffff !important;
        }
        :global(html.dark) .trip-add-btn {
          background: #1e3a8a !important;
          color: #bfdbfe !important;
        }
        :global(html.dark) .trip-details {
          background: #18181b !important;
          border-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .trip-toggle {
          background: rgba(255, 255, 255, 0.05) !important;
        }
        :global(html.dark) .trip-toggle label {
          color: #93c5fd !important;
        }
        :global(html.dark) .bill-card {
          background: #18181b !important;
          border-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .bill-card:hover {
          border-color: rgba(255, 255, 255, 0.3) !important;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5) !important;
        }
        :global(html.dark) .bill-card.bill-locked {
          background: rgba(6, 78, 59, 0.25) !important;
          border-left: 4px solid #10b981 !important;
        }
        :global(html.dark) .bill-card-title {
          color: #ffffff !important;
        }
        :global(html.dark) .bill-card-menu {
          color: #a1a1aa !important;
        }
        :global(html.dark) .bill-card-menu:hover {
          background: rgba(255, 255, 255, 0.1) !important;
          color: #ffffff !important;
        }
        :global(html.dark) .bill-card-meta-label {
          color: #71717a !important;
        }
        :global(html.dark) .bill-card-meta-value {
          color: #f4f4f5 !important;
        }
        :global(html.dark) .bill-payment-status.status-paid {
          background: rgba(16, 185, 129, 0.15) !important;
          color: #6ee7b7 !important;
          border: 1px solid rgba(16, 185, 129, 0.3) !important;
        }
        :global(html.dark) .bill-payment-status.status-unpaid {
          background: rgba(239, 68, 68, 0.15) !important;
          color: #fca5a5 !important;
          border: 1px solid rgba(239, 68, 68, 0.3) !important;
        }
        :global(html.dark) .bill-card-footer {
          border-top-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .bill-card-btn {
          background: rgba(255, 255, 255, 0.08) !important;
          color: #f4f4f5 !important;
        }
        :global(html.dark) .bill-card-btn:hover {
          background: rgba(255, 255, 255, 0.15) !important;
        }
        :global(html.dark) .bill-card-btn.primary {
          background: #ffffff !important;
          color: #000000 !important;
        }
        :global(html.dark) .bill-card-btn.primary:hover {
          background: #e4e4e7 !important;
        }
        :global(html.dark) .bill-card-btn:disabled,
        :global(html.dark) .bill-card.bill-locked .bill-card-btn.primary,
        :global(html.dark) .context-menu-item:disabled,
        :global(html.dark) .cursor-not-allowed,
        :global(html.dark) button:disabled {
          cursor: not-allowed !important;
          pointer-events: auto !important;
        }
        :global(html.dark) .bill-card.bill-locked .bill-card-btn.primary:hover {
          background: #3f3f46 !important;
          cursor: not-allowed !important;
        }
        :global(html.dark) .context-menu {
          background: #18181b !important;
          border-color: rgba(255, 255, 255, 0.15) !important;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.7) !important;
        }
        :global(html.dark) .context-menu-item {
          color: #d4d4d8 !important;
        }
        :global(html.dark) .context-menu-item:hover {
          background: rgba(255, 255, 255, 0.08) !important;
          color: #ffffff !important;
        }
        :global(html.dark) .bills-table {
          background: #18181b !important;
          border-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .bills-table th {
          background: rgba(255, 255, 255, 0.04) !important;
          color: #a1a1aa !important;
          border-bottom-color: rgba(255, 255, 255, 0.1) !important;
        }
        :global(html.dark) .bills-table td {
          color: #f4f4f5 !important;
          border-bottom-color: rgba(255, 255, 255, 0.06) !important;
        }
        :global(html.dark) .bills-table tr:hover {
          background: rgba(255, 255, 255, 0.04) !important;
        }
      `}</style>

      {/* =========================================================================
          VIEW 1: DASHBOARD VIEW (Reference repo: pages/dashboard.html)
      ========================================================================= */}
      {view === 'dashboard' && (
        <div className="space-y-6">
          {/* Top Action Bar with Create New Bill */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2 border-b border-gray-200 dark:border-white/10">
            <div>
              <h2 className="text-[clamp(1.25rem,2.5vw,1.75rem)] font-bold text-gray-900 dark:text-white tracking-tight">Freight Bills</h2>
              <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400 mt-0.5">Manage and generate freight bills</p>
            </div>
            <button
              type="button"
              onClick={handleCreateNewBill}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-black text-white dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-sm font-semibold rounded-lg shadow-sm hover:bg-neutral-800 transition-all cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 text-white dark:text-black" />
              <span>Create New Bill</span>
            </button>
          </div>

          {/* Pure Database-Backed Dynamic KPI Dashboard Bar */}
          <KpiDashboardBar
            category="invoices"
            availableCards={invoiceCards}
            defaultKeys={defaultInvoiceKeys}
          />

          {/* SEARCH & EXTENSIVE FILTERS BAR */}
          <div className="p-3.5 sm:p-4 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-xs space-y-3">
            {/* Top Row: Full Search Bar & View Mode Switcher & Sort */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search anything: Bill #, Vehicle, Driver, Place, Consignee, Amount, DC No..."
                  className="w-full h-10 pl-9 pr-9 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-xs sm:text-sm font-medium shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-gray-400 dark:placeholder:text-zinc-500"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    title="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-400 dark:text-zinc-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Action Controls: Sort Dropdown, Cards vs Table View Mode & Export PDF Toggle */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                {/* Sort Order Dropdown */}
                <div className="relative flex-1 min-w-[140px] sm:flex-none filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'sort' ? null : 'sort');
                    }}
                    className="w-full md:w-auto h-10 inline-flex items-center justify-between md:justify-start gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-800 dark:text-zinc-200 border-gray-300 dark:border-zinc-700 shadow-xs"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate max-w-[125px] sm:max-w-[150px]">
                        {sortOrder === 'bill_desc'
                          ? 'Bill # (Highest)'
                          : sortOrder === 'bill_asc'
                          ? 'Bill # (Lowest)'
                          : sortOrder === 'date_desc'
                          ? 'Date (Newest)'
                          : sortOrder === 'date_asc'
                          ? 'Date (Oldest)'
                          : sortOrder === 'amount_desc'
                          ? 'Amount (Highest)'
                          : 'Amount (Lowest)'}
                      </span>
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'sort' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'sort' && (
                    <div
                      className="absolute right-0 top-full mt-1.5 w-56 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1 font-bold text-gray-800 dark:text-zinc-200 text-xs">
                        Sort Bills By
                      </div>
                      <div className="space-y-0.5">
                        {[
                          { value: 'bill_desc', label: 'Bill # (Highest 1st)' },
                          { value: 'bill_asc', label: 'Bill # (Lowest 1st)' },
                          { value: 'date_desc', label: 'Date (Newest 1st)' },
                          { value: 'date_asc', label: 'Date (Oldest 1st)' },
                          { value: 'amount_desc', label: 'Amount (Highest 1st)' },
                          { value: 'amount_asc', label: 'Amount (Lowest 1st)' },
                        ].map((opt) => {
                          const isSelected = sortOrder === opt.value;
                          return (
                            <div
                              key={opt.value}
                              onClick={() => {
                                setSortOrder(opt.value);
                                setOpenFilterDropdown(null);
                              }}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                  : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* View Mode Toggle: Cards vs Table */}
                <div className="h-10 inline-flex items-center rounded-xl border border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950 p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('card')}
                    title="Card View"
                    className={`h-full flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      viewMode === 'card'
                        ? 'bg-white dark:bg-zinc-800 text-black dark:text-white shadow-xs'
                        : 'text-gray-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    title="Table View"
                    className={`h-full flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      viewMode === 'table'
                        ? 'bg-white dark:bg-zinc-800 text-black dark:text-white shadow-xs'
                        : 'text-gray-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    <TableIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Table</span>
                  </button>
                </div>

                {/* Toggle Button for Multi-Bill PDF / ZIP Export Mode */}
                <button
                  type="button"
                  onClick={() => setIsSelectExportMode((prev) => !prev)}
                  title="Toggle Select & Export PDF Mode"
                  className={`h-10 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer shrink-0 ${
                    isSelectExportMode
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm hover:bg-blue-700'
                      : 'bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-200 border-gray-200 dark:border-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isSelectExportMode ? 'Done Selecting' : 'Export PDF'}</span>
                  {selectedBillNumbers.length > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        isSelectExportMode
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                      }`}
                    >
                      {selectedBillNumbers.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Bottom Row: Multi-Filter Dropdowns (Wrap cleanly on mobile, tablet portrait & desktop so dropdowns are never clipped) */}
            <div className="pt-2 border-t border-gray-100 dark:border-white/5">
              <div className="flex flex-wrap items-center gap-2 overflow-visible">
                <span className="text-[11px] font-bold text-gray-400 dark:text-zinc-500 uppercase tracking-wider flex items-center gap-1 shrink-0 mr-0.5">
                  <Filter className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Filters</span>
                </span>

                {/* 1. Vehicle Filter */}
                <div className="relative shrink-0 filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'vehicle' ? null : 'vehicle');
                    }}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      vehicleFilter
                        ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                        : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate max-w-[130px]">{vehicleFilter || 'All Vehicles'}</span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'vehicle' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'vehicle' && (
                    <div
                      className="absolute left-0 top-full mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1">
                        <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Filter Vehicle</span>
                        {vehicleFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setVehicleFilter('');
                              setOpenFilterDropdown(null);
                            }}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="max-h-56 overflow-y-auto space-y-0.5">
                        <div
                          onClick={() => {
                            setVehicleFilter('');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            !vehicleFilter
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span>All Vehicles</span>
                          {!vehicleFilter && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        {vehicleOptions.map((v) => {
                          const isSelected = vehicleFilter === v;
                          return (
                            <div
                              key={v}
                              onClick={() => {
                                setVehicleFilter(v);
                                setOpenFilterDropdown(null);
                              }}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                  : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Truck className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`} />
                                <span className="truncate">{v}</span>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ml-2" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Branch / Place Filter */}
                <div className="relative shrink-0 filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'branch' ? null : 'branch');
                    }}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      branchFilter
                        ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                        : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate max-w-[130px]">
                      {branchFilter === '__unassigned__' ? 'No Place' : (branchFilter || 'All Places')}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'branch' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'branch' && (
                    <div
                      className="absolute left-0 top-full mt-1.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-3 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-zinc-800 px-1">
                        <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Filter Place / Branch</span>
                        {branchFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setBranchFilter('');
                              setCurrentPage(1);
                              setOpenFilterDropdown(null);
                            }}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                        <div
                          onClick={() => {
                            setBranchFilter('');
                            setCurrentPage(1);
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            !branchFilter
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span>All Places</span>
                          {!branchFilter && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>

                        <div
                          onClick={() => {
                            setBranchFilter('__unassigned__');
                            setCurrentPage(1);
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            branchFilter === '__unassigned__'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span className="italic text-gray-500">No Place Assigned</span>
                          {branchFilter === '__unassigned__' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>

                        {availableBranches.map((branch) => {
                          const isSelected = branchFilter.toLowerCase() === branch.toLowerCase();
                          if (editingBranch === branch) {
                            return (
                              <div
                                key={branch}
                                className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800"
                              >
                                <input
                                  type="text"
                                  value={editingBranchValue}
                                  onChange={(e) => setEditingBranchValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleEditBranch(branch, editingBranchValue);
                                    } else if (e.key === 'Escape') {
                                      setEditingBranch(null);
                                    }
                                  }}
                                  autoFocus
                                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleEditBranch(branch, editingBranchValue)}
                                  className="p-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer shrink-0"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingBranch(null)}
                                  className="p-1 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={branch}
                              onClick={() => {
                                setBranchFilter(branch);
                                setCurrentPage(1);
                                setOpenFilterDropdown(null);
                              }}
                              className={`group flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                  : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate min-w-0">
                                <MapPin className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`} />
                                <span className="truncate">{branch}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 ml-2">
                                {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingBranch(branch);
                                    setEditingBranchValue(branch);
                                  }}
                                  title={`Edit "${branch}"`}
                                  className="opacity-100 p-1 text-gray-500 hover:text-blue-600 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-all cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteBranch(branch);
                                  }}
                                  title={`Delete "${branch}"`}
                                  className="opacity-100 p-1 text-gray-500 hover:text-red-600 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Add place footer */}
                      <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-zinc-800 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newBranchInput}
                          onChange={(e) => setNewBranchInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (newBranchInput.trim()) {
                                const trimmed = newBranchInput.trim();
                                handleAddBranch();
                                setBranchFilter(trimmed);
                                setCurrentPage(1);
                              }
                            }
                          }}
                          placeholder="New place name..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (newBranchInput.trim()) {
                              const trimmed = newBranchInput.trim();
                              handleAddBranch();
                              setBranchFilter(trimmed);
                              setCurrentPage(1);
                            }
                          }}
                          className="shrink-0 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Driver Filter */}
                <div className="relative shrink-0 filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'driver' ? null : 'driver');
                    }}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      driverFilter
                        ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                        : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate max-w-[130px]">{driverFilter || 'All Drivers'}</span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'driver' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'driver' && (
                    <div
                      className="absolute left-0 sm:left-auto sm:right-0 md:left-0 top-full mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1">
                        <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Filter Driver</span>
                        {driverFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setDriverFilter('');
                              setOpenFilterDropdown(null);
                            }}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="max-h-56 overflow-y-auto space-y-0.5">
                        <div
                          onClick={() => {
                            setDriverFilter('');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            !driverFilter
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span>All Drivers</span>
                          {!driverFilter && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        {driverOptions.map((d) => {
                          const isSelected = driverFilter === d;
                          return (
                            <div
                              key={d}
                              onClick={() => {
                                setDriverFilter(d || '');
                                setOpenFilterDropdown(null);
                              }}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                  : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <User className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`} />
                                <span className="truncate">{d}</span>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ml-2" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Payment Status Filter */}
                <div className="relative shrink-0 filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'status' ? null : 'status');
                    }}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      statusFilter
                        ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                        : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate max-w-[130px]">
                      {statusFilter === 'paid' ? 'Received (Paid)' : statusFilter === 'unpaid' ? 'Not Received' : 'All Payments'}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'status' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'status' && (
                    <div
                      className="absolute left-0 sm:left-auto sm:right-0 md:left-0 top-full mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1">
                        <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Payment Status</span>
                        {statusFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('');
                              setOpenFilterDropdown(null);
                            }}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div
                          onClick={() => {
                            setStatusFilter('');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            !statusFilter
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span>All Payments</span>
                          {!statusFilter && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        <div
                          onClick={() => {
                            setStatusFilter('paid');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            statusFilter === 'paid'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span>Received (Paid)</span>
                          </div>
                          {statusFilter === 'paid' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        <div
                          onClick={() => {
                            setStatusFilter('unpaid');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            statusFilter === 'unpaid'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                            <span>Not Received (Pending)</span>
                          </div>
                          {statusFilter === 'unpaid' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Lock Status Filter */}
                <div className="relative shrink-0 filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'lock' ? null : 'lock');
                    }}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      lockFilter
                        ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                        : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate max-w-[130px]">
                      {lockFilter === 'locked' ? 'Locked' : lockFilter === 'unlocked' ? 'Unlocked' : 'All Lock States'}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'lock' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'lock' && (
                    <div
                      className="absolute right-0 sm:right-auto sm:left-0 md:right-0 top-full mt-1.5 w-56 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1">
                        <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Lock Status</span>
                        {lockFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setLockFilter('');
                              setOpenFilterDropdown(null);
                            }}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div
                          onClick={() => {
                            setLockFilter('');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            !lockFilter
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span>All Lock States</span>
                          {!lockFilter && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        <div
                          onClick={() => {
                            setLockFilter('locked');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            lockFilter === 'locked'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Lock className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
                            <span>Locked</span>
                          </div>
                          {lockFilter === 'locked' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        <div
                          onClick={() => {
                            setLockFilter('unlocked');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            lockFilter === 'unlocked'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Unlock className="w-3.5 h-3.5 text-gray-400" />
                            <span>Unlocked</span>
                          </div>
                          {lockFilter === 'unlocked' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 6. Month / Period Filter (includes Last 15 Days) */}
                <div className="relative shrink-0 filter-dropdown-container">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFilterDropdown(openFilterDropdown === 'month' ? null : 'month');
                    }}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      monthFilter
                        ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                        : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate max-w-[130px]">
                      {monthFilter === '__15days__'
                        ? 'Last 15 Days'
                        : monthFilter
                        ? formatMonthLabel(monthFilter)
                        : 'All Months'}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${openFilterDropdown === 'month' ? 'rotate-180 text-blue-600' : ''}`} />
                  </button>

                  {openFilterDropdown === 'month' && (
                    <div
                      className="absolute right-0 top-full mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1">
                        <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Filter Period / Month</span>
                        {monthFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setMonthFilter('');
                              setOpenFilterDropdown(null);
                            }}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="max-h-56 overflow-y-auto space-y-0.5">
                        <div
                          onClick={() => {
                            setMonthFilter('');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            !monthFilter
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <span>All Months</span>
                          {!monthFilter && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                        </div>
                        <div
                          onClick={() => {
                            setMonthFilter('__15days__');
                            setOpenFilterDropdown(null);
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                            monthFilter === '__15days__'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Clock className={`w-3.5 h-3.5 shrink-0 ${monthFilter === '__15days__' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`} />
                            <span>Last 15 Days</span>
                          </div>
                          {monthFilter === '__15days__' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ml-2" />}
                        </div>
                        {monthOptions.map((m) => {
                          const isSelected = monthFilter === m;
                          return (
                            <div
                              key={m}
                              onClick={() => {
                                setMonthFilter(m);
                                setOpenFilterDropdown(null);
                              }}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                  : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Calendar className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`} />
                                <span className="truncate">{formatMonthLabel(m)}</span>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ml-2" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Reset Filters Button */}
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors cursor-pointer shrink-0 ml-auto md:ml-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Filters ({activeFilterCount})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Bulk Select & PDF / ZIP Export Bar (Shown only when Export PDF toggle is ON) */}
            {isSelectExportMode && (
              <div className="pt-3 border-t border-gray-100 dark:border-white/5 space-y-3 animate-in fade-in duration-150">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 p-3 rounded-xl bg-gray-50/90 dark:bg-zinc-950/70 border border-gray-200/80 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider mr-1">
                      Quick Select:
                    </span>
                    <button
                      type="button"
                      onClick={() => selectBillsByPreset('all_filtered')}
                      className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer"
                    >
                      All Filtered ({filteredBills.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => selectBillsByPreset('this_month')}
                      className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer"
                    >
                      This Month
                    </button>
                    <button
                      type="button"
                      onClick={() => selectBillsByPreset('15days')}
                      className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer"
                    >
                      Last 15 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => selectBillsByPreset('unpaid')}
                      className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 transition-colors cursor-pointer"
                    >
                      Unpaid
                    </button>
                    <button
                      type="button"
                      onClick={() => selectBillsByPreset('paid')}
                      className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                    >
                      Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBulkDatePicker((prev) => !prev)}
                      className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        showBulkDatePicker
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/60 hover:bg-blue-100 dark:hover:bg-blue-900/50'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Custom Date Range</span>
                    </button>
                    {selectedBillNumbers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => selectBillsByPreset('clear')}
                        className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        Clear ({selectedBillNumbers.length})
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {/* PDF Quality Select (Recommended / Highest Quality) */}
                    <StyledSelectDropdown
                      title="PDF Quality"
                      value={pdfQuality}
                      defaultValue="recommended"
                      onChange={(val) => setPdfQuality(val as 'recommended' | 'highest')}
                      options={[
                        { value: 'recommended', label: 'Recommended (Small & Crisp)' },
                        { value: 'highest', label: 'Highest Quality' },
                      ]}
                      menuWidthClass="w-60"
                    />

                    <button
                      type="button"
                      disabled={selectedBillNumbers.length === 0 || isBulkExporting}
                      onClick={handleDownloadSelectedBills}
                      className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer shadow-xs shrink-0"
                    >
                      {isBulkExporting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            {bulkExportProgress
                              ? `Generating ${bulkExportProgress.current}/${bulkExportProgress.total}...`
                              : 'Exporting...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {selectedBillNumbers.length === 0
                              ? 'Select Bills to Download'
                              : selectedBillNumbers.length === 1
                              ? 'Download PDF (1)'
                              : `Download ZIP (${selectedBillNumbers.length})`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {showBulkDatePicker && (
                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,180px)_minmax(0,180px)_auto] items-end gap-3 p-3 rounded-xl bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 mb-1">
                        From Date
                      </label>
                      <CustomDatePicker
                        value={bulkSelectFromDate}
                        onChange={(val) => setBulkSelectFromDate(val)}
                        placeholder="DD-MM-YYYY"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 mb-1">
                        To Date
                      </label>
                      <CustomDatePicker
                        value={bulkSelectToDate}
                        onChange={(val) => setBulkSelectToDate(val)}
                        placeholder="DD-MM-YYYY"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={selectBillsByCustomDateRange}
                      className="h-[38px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Select Bills in Range
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bills List / Cards Display */}
          {loading ? (
            <LoadingSpinner label="Loading bills..." fullScreen />
          ) : filteredBills.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-gray-300 dark:border-white/15 rounded-xl bg-white dark:bg-zinc-900/60">
              <FileText className="w-8 h-8 text-gray-400 dark:text-gray-500 mx-auto mb-2" />
              <h3 className="text-base font-bold text-gray-700 dark:text-gray-200">No bills found</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Try adjusting your filters or create a new bill.</p>
              <button
                type="button"
                onClick={handleCreateNewBill}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-black text-white dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold rounded-lg hover:bg-neutral-800 transition-all cursor-pointer shadow-sm active:scale-95"
              >
                <Plus className="w-4 h-4 text-white dark:text-black" />
                <span>Create New Bill</span>
              </button>
            </div>
          ) : viewMode === 'card' ? (
            /* EXACT CARD VIEW FROM REFERENCE REPO (dashboard.js line 754) */
            <div className="bills-grid">
              {paginatedBills.map((bill) => {
                const totalAmount = calculateBillTotal(bill);
                const tdsRate = getBillTdsRate(bill);
                const receivableAmount = calculateBillReceivable(bill);
                const paymentStatus = bill.status === 'paid' ? 'Received' : 'Not Received';
                const statusClass = bill.status === 'paid' ? 'status-paid' : 'status-unpaid';
                const updatedDateStr = bill.updatedAt
                  ? new Date(bill.updatedAt).toLocaleDateString('en-IN')
                  : bill.date;

                const isCardSelected = isSelectExportMode && selectedBillNumbers.includes(String(bill.billNumber));

                return (
                  <div
                    key={bill.billNumber}
                    onClick={(e) => {
                      if (!isSelectExportMode) return;
                      const targetEl = e.target as HTMLElement;
                      if (targetEl.closest('button, a, input, select, textarea, .branch-dropdown-container, .bill-payment-status')) {
                        return;
                      }
                      toggleBillSelection(bill.billNumber);
                    }}
                    className={`bill-card flex flex-col justify-between h-full transition-all ${bill.locked ? 'bill-locked' : ''} ${
                      isSelectExportMode ? 'cursor-pointer select-none' : ''
                    } ${
                      isCardSelected
                        ? '!bg-blue-50/95 dark:!bg-blue-950/45 !border-blue-500 dark:!border-blue-400 ring-2 ring-blue-500/60 shadow-md'
                        : ''
                    }`}
                  >
                    <div className="bill-card-header">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          {isSelectExportMode && (
                            <input
                              type="checkbox"
                              checked={selectedBillNumbers.includes(String(bill.billNumber))}
                              onChange={() => toggleBillSelection(bill.billNumber)}
                              aria-label={`Select bill ${bill.billNumber}`}
                              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          )}
                          <div className="text-xs text-gray-400 dark:text-zinc-500 uppercase tracking-wider">
                            Bill Number
                          </div>
                        </div>
                        <div className="bill-card-title flex items-center gap-1.5">
                          <span>{bill.billNumber}</span>
                          {bill.locked && <Lock className="w-3.5 h-3.5 text-green-600 dark:text-green-400 inline-block" />}
                        </div>
                        <div className="text-sm text-gray-500 dark:text-zinc-400 mt-2">{bill.vehicleNumber}</div>
                      </div>

                      {/* Header Actions: Branch Dropdown (to the left of 3-dot menu) + 3-dot Menu */}
                      <div className="flex items-center gap-1.5 self-start">
                        {/* Branch / Place Dropdown Selector */}
                        <div className="relative branch-dropdown-container">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveBranchMenuId(activeBranchMenuId === bill.billNumber ? null : bill.billNumber);
                              setActiveMenuId(null);
                            }}
                            title={bill.branch ? `Assigned Place: ${bill.branch}` : 'Assign Branch / Place'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                              bill.branch
                                ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
                                : 'bg-gray-50 hover:bg-gray-100 dark:bg-zinc-800/60 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 border-gray-200 dark:border-zinc-700'
                            }`}
                          >
                            <MapPin className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="truncate max-w-[85px]">{bill.branch || '+ Place'}</span>
                            <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
                          </button>

                          {/* Branch Dropdown Menu */}
                          {activeBranchMenuId === bill.billNumber && (
                            <div
                              className="absolute right-0 top-full mt-1.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-3 text-xs box-border"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-zinc-800">
                                <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">Assign Place / Branch</span>
                                {bill.branch && (
                                  <button
                                    type="button"
                                    onClick={() => handleAssignBranch(bill.billNumber, '')}
                                    className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>

                              {/* Available places list */}
                              <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                                {availableBranches.map((branch) => {
                                  const isSelected = (bill.branch || '').toLowerCase() === branch.toLowerCase();
                                  if (editingBranch === branch) {
                                    return (
                                      <div
                                        key={branch}
                                        className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800"
                                      >
                                        <input
                                          type="text"
                                          value={editingBranchValue}
                                          onChange={(e) => setEditingBranchValue(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleEditBranch(branch, editingBranchValue);
                                            } else if (e.key === 'Escape') {
                                              setEditingBranch(null);
                                            }
                                          }}
                                          autoFocus
                                          className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleEditBranch(branch, editingBranchValue)}
                                          className="p-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer shrink-0"
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingBranch(null)}
                                          className="p-1 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    );
                                  }
                                  return (
                                    <div
                                      key={branch}
                                      className={`group flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                        isSelected
                                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                          : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-800 dark:text-zinc-200'
                                      }`}
                                      onClick={() => handleAssignBranch(bill.billNumber, branch)}
                                    >
                                      <div className="flex items-center gap-2 truncate min-w-0">
                                        <MapPin className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`} />
                                        <span className="truncate">{branch}</span>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0 ml-2">
                                        {isSelected && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingBranch(branch);
                                            setEditingBranchValue(branch);
                                          }}
                                          title={`Edit "${branch}"`}
                                          className="opacity-100 p-1 text-gray-500 hover:text-blue-600 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-all cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteBranch(branch);
                                          }}
                                          title={`Delete "${branch}"`}
                                          className="opacity-100 p-1 text-gray-500 hover:text-red-600 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 transition-all cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Add New Place Form */}
                              <div className="pt-2.5 mt-2 border-t border-gray-100 dark:border-zinc-800 flex items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="New place name..."
                                  value={newBranchInput}
                                  onChange={(e) => setNewBranchInput(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddBranch(bill.billNumber);
                                    }
                                  }}
                                  className="min-w-0 flex-1 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800/80 text-xs text-gray-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddBranch(bill.billNumber)}
                                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs cursor-pointer shrink-0 transition-colors shadow-xs active:scale-95"
                                >
                                  Add
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* 3-dots Menu Button */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(activeMenuId === bill.billNumber ? null : bill.billNumber);
                              setActiveBranchMenuId(null);
                            }}
                            className="bill-card-menu"
                          >
                            ⋮
                          </button>

                          {/* EXACT CONTEXT MENU DROPDOWN (Reference dashboard.css / js) */}
                          {activeMenuId === bill.billNumber && (
                            <div className="context-menu">
                              <button
                                type="button"
                                disabled={bill.locked}
                                onClick={() => {
                                  if (bill.locked) return;
                                  openEditor(bill);
                                  setActiveMenuId(null);
                                }}
                                title={bill.locked ? 'This bill is locked because it is received' : 'Edit Bill'}
                                className={`context-menu-item ${bill.locked ? 'opacity-50 cursor-not-allowed text-gray-400 dark:text-zinc-500' : ''}`}
                                style={bill.locked ? { cursor: 'not-allowed', pointerEvents: 'auto' } : undefined}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>{bill.locked ? 'Edit (Locked)' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openEditor(bill);
                                  setActiveMenuId(null);
                                }}
                                className="context-menu-item"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  handlePrint(bill);
                                }}
                                className="context-menu-item"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Print</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateBill(bill)}
                                className="context-menu-item"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Duplicate</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTogglePaymentStatus(bill.billNumber)}
                                className="context-menu-item"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
                                <span>{bill.status === 'paid' ? 'Mark as Not Received' : 'Mark as Received'}</span>
                              </button>
                              {bill.status === 'paid' && (
                                <button
                                  type="button"
                                  onClick={(e) => openPaymentModal(bill, e)}
                                  className="context-menu-item text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>Edit Received Amount</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleToggleLock(bill.billNumber)}
                                className="context-menu-item"
                              >
                                {bill.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                <span>{bill.locked ? 'Unlock Bill' : 'Lock Bill'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setTdsModalBill(bill);
                                  setTdsInput(String(bill.tdsPercentage !== undefined && bill.tdsPercentage !== null ? bill.tdsPercentage : 1));
                                }}
                                className="context-menu-item text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                              >
                                <Percent className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <span>Edit TDS ({bill.tdsPercentage !== undefined && bill.tdsPercentage !== null ? bill.tdsPercentage : 1}%)</span>
                              </button>
                              <div className="border-t border-gray-200 dark:border-white/10 my-1"></div>
                              <button
                                type="button"
                                onClick={() => handleDeleteBill(bill.billNumber)}
                                className="context-menu-item text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="bill-card-meta">
                      <div className="bill-card-meta-row">
                        <span className="bill-card-meta-label">Date</span>
                        <span className="bill-card-meta-value">{bill.date || 'N/A'}</span>
                      </div>
                      <div className="bill-card-meta-row">
                        <span className="bill-card-meta-label">Trips</span>
                        <span className="bill-card-meta-value">{bill.visibleTrips}</span>
                      </div>
                      <div className="bill-card-meta-row">
                        <span className="bill-card-meta-label">Total Amount</span>
                        <span className="bill-card-meta-value text-green-600 dark:text-emerald-400 font-bold">
                          ₹ {totalAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="bill-card-meta-row">
                        <span className="bill-card-meta-label" title={`Deducted TDS: ${tdsRate}% (cut by company)`}>
                          Total Receivable Amount
                        </span>
                        <span className="bill-card-meta-value text-blue-600 dark:text-blue-400 font-bold font-mono">
                          ₹ {receivableAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="bill-card-meta-row">
                        <span className="bill-card-meta-label">Last Updated</span>
                        <span className="bill-card-meta-value text-gray-500 dark:text-zinc-400">{updatedDateStr}</span>
                      </div>
                      <div className="bill-card-meta-row">
                        <span className="bill-card-meta-label">Payment Status</span>
                        <span
                          className={`bill-payment-status ${statusClass} cursor-pointer`}
                          onClick={(e) => handleTogglePaymentStatus(bill.billNumber, e)}
                        >
                          {paymentStatus}
                        </span>
                      </div>
                      {bill.status === 'paid' && bill.paymentReceivedDate && (
                        <div className="bill-card-meta-row">
                          <span className="bill-card-meta-label">Received Date</span>
                          <span className="bill-card-meta-value text-emerald-700 dark:text-emerald-400 font-semibold font-mono flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>{bill.paymentReceivedDate}</span>
                          </span>
                        </div>
                      )}
                      {bill.status === 'paid' && (
                        <div className="bill-card-meta-row">
                          <span className="bill-card-meta-label">Amount Received</span>
                          <span
                            className={`bill-card-meta-value font-mono font-bold ${
                              bill.receivedAmount !== undefined &&
                              Math.round(Number(bill.receivedAmount)) !== Math.round(receivableAmount)
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            ₹ {(bill.receivedAmount !== undefined ? Number(bill.receivedAmount) : receivableAmount).toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      {bill.locked && (
                        <div className="bill-card-meta-row">
                          <span className="bill-card-meta-label text-green-600 dark:text-green-400 font-semibold">
                            Status
                          </span>
                          <span className="text-green-600 dark:text-green-400 font-semibold text-xs">Locked</span>
                        </div>
                      )}
                    </div>

                    <div className="bill-card-footer">
                      <button
                        type="button"
                        onClick={() => {
                          if (bill.locked) return;
                          openEditor(bill);
                        }}
                        disabled={bill.locked}
                        title={bill.locked ? 'This bill is locked because it is received' : 'Edit Bill'}
                        className={`bill-card-btn primary ${bill.locked ? 'opacity-60 cursor-not-allowed bg-gray-400 hover:bg-gray-400 dark:bg-zinc-700 dark:hover:bg-zinc-700' : ''}`}
                        style={bill.locked ? { cursor: 'not-allowed', pointerEvents: 'auto' } : undefined}
                      >
                        {bill.locked ? <Lock className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                        <span>{bill.locked ? 'Locked' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrint(bill)}
                        className="bill-card-btn"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* EXACT TABLE VIEW FROM REFERENCE REPO (dashboard.js line 693) */
            <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-zinc-900 shadow-xs">
              <div className="overflow-x-auto w-full">
              <table className="bills-table !border-0 !rounded-none">
                <thead>
                  <tr>
                    {isSelectExportMode && (
                      <th className="w-9 text-center">
                        <input
                          type="checkbox"
                          checked={
                            paginatedBills.length > 0 &&
                            paginatedBills.every((b) => selectedBillNumbers.includes(String(b.billNumber)))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              const pageNums = paginatedBills.map((b) => String(b.billNumber));
                              setSelectedBillNumbers((prev) => Array.from(new Set([...prev, ...pageNums])));
                            } else {
                              const pageSet = new Set(paginatedBills.map((b) => String(b.billNumber)));
                              setSelectedBillNumbers((prev) => prev.filter((n) => !pageSet.has(n)));
                            }
                          }}
                          aria-label="Select all bills on page"
                          className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th>Bill No</th>
                    <th>Date</th>
                    <th>Vehicle</th>
                    <th>Trips</th>
                    <th>Total Amount</th>
                    <th>Payment Status</th>
                    <th>Last Updated</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedBills.map((bill) => {
                    const totalAmount = calculateBillTotal(bill);
                    const paymentStatus = bill.status === 'paid' ? 'Received' : 'Not Received';
                    const statusClass = bill.status === 'paid' ? 'status-paid' : 'status-unpaid';
                    const updatedDateStr = bill.updatedAt
                      ? new Date(bill.updatedAt).toLocaleDateString('en-IN')
                      : bill.date;
                    const isRowSelected = isSelectExportMode && selectedBillNumbers.includes(String(bill.billNumber));

                    return (
                      <tr
                        key={bill.billNumber}
                        onClick={(e) => {
                          if (!isSelectExportMode) return;
                          const targetEl = e.target as HTMLElement;
                          if (targetEl.closest('button, a, input, select, textarea, .bill-payment-status')) {
                            return;
                          }
                          toggleBillSelection(bill.billNumber);
                        }}
                        className={`${isSelectExportMode ? 'cursor-pointer select-none' : ''} ${
                          isRowSelected ? '!bg-blue-100/80 dark:!bg-blue-950/55' : ''
                        }`}
                      >
                        {isSelectExportMode && (
                          <td className="text-center">
                            <input
                              type="checkbox"
                              checked={selectedBillNumbers.includes(String(bill.billNumber))}
                              onChange={() => toggleBillSelection(bill.billNumber)}
                              aria-label={`Select bill ${bill.billNumber}`}
                              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="font-bold">
                          {bill.billNumber}
                          {bill.locked && <Lock className="w-3 h-3 text-green-600 dark:text-green-400 inline ml-1" />}
                        </td>
                        <td className="font-mono">{bill.date || 'N/A'}</td>
                        <td className="font-mono font-semibold">{bill.vehicleNumber}</td>
                        <td>{bill.visibleTrips} {bill.visibleTrips === 1 ? 'trip' : 'trips'}</td>
                        <td className="font-bold text-green-600 dark:text-emerald-400">₹ {totalAmount.toLocaleString('en-IN')}</td>
                        <td>
                          <div className="flex flex-col items-start gap-0.5">
                            <span
                              className={`bill-payment-status ${statusClass} cursor-pointer`}
                              onClick={(e) => handleTogglePaymentStatus(bill.billNumber, e)}
                            >
                              {paymentStatus}
                            </span>
                            {bill.status === 'paid' && (
                              <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                <span>
                                  ₹ {(bill.receivedAmount !== undefined ? Number(bill.receivedAmount) : calculateBillReceivable(bill)).toLocaleString('en-IN')}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => openPaymentModal(bill, e)}
                                  title="Edit Received Amount"
                                  className="p-0.5 rounded text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                            {bill.status === 'paid' && bill.paymentReceivedDate && (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                <span>{bill.paymentReceivedDate}</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="text-gray-500 dark:text-zinc-400 text-xs">{updatedDateStr}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            disabled={bill.locked}
                            onClick={() => {
                              if (bill.locked) return;
                              openEditor(bill);
                            }}
                            title={bill.locked ? 'This bill is locked because it is received' : 'Edit Bill'}
                            className={`p-1 rounded font-semibold text-xs mr-2 ${bill.locked ? 'opacity-50 text-gray-400 dark:text-zinc-600 cursor-not-allowed' : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-blue-600 dark:text-blue-400 cursor-pointer'}`}
                            style={bill.locked ? { cursor: 'not-allowed', pointerEvents: 'auto' } : undefined}
                          >
                            {bill.locked ? 'Locked' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrint(bill)}
                            className="p-1 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded text-gray-700 dark:text-gray-300 text-xs cursor-pointer"
                          >
                            Print
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          )}

          {/* Pagination Controls Bar per instructions.md (Max 20 items per page) */}
          {filteredBills.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-200 dark:border-white/10">
              <div className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Showing <span className="font-semibold text-gray-900 dark:text-white">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> to{' '}
                <span className="font-semibold text-gray-900 dark:text-white">
                  {Math.min(currentPage * ITEMS_PER_PAGE, filteredBills.length)}
                </span>{' '}
                of <span className="font-semibold text-gray-900 dark:text-white">{filteredBills.length}</span> bills
              </div>

              {totalPages > 1 && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-white/15 bg-white dark:bg-zinc-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={`min-w-[32px] h-8 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        currentPage === page
                          ? 'bg-black text-white dark:bg-white dark:text-black'
                          : 'border border-gray-300 dark:border-white/15 bg-white dark:bg-zinc-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {page}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-white/15 bg-white dark:bg-zinc-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          VIEW 2: INVOICE CREATION & LIVE PREVIEW (Reference repo: pages/invoice.html)
      ========================================================================= */}
      {view === 'editor' && (
        <div className="w-full">
          {/* Top Back Navigation Bar */}
          <div className="mb-3 pb-2.5 border-b border-gray-200 dark:border-zinc-800 flex items-center justify-between no-print gap-2">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  window.history.back();
                } else {
                  closeEditor();
                }
              }}
              aria-label="Back to Freight Bills"
              title="Return to Freight Bills list"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-zinc-900 text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/10 text-xs font-semibold transition-all cursor-pointer select-none active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Freight Bills</span>
            </button>
            <span className="text-xs text-gray-500 dark:text-zinc-400 font-medium font-mono">
              Editing Freight Bill #{currentBill.billNumber}
            </span>
          </div>

          {/* Mobile & Tablet Segmented View Switcher: Data Entry Form vs. Live A4 Preview */}
          <div className="lg:hidden flex items-center gap-1 p-1 rounded-2xl bg-gray-100 dark:bg-zinc-800/80 border border-gray-200 dark:border-zinc-700/60 mt-1 mb-3.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setMobileEditorTab('form')}
              className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[clamp(0.72rem,3vw,0.85rem)] font-bold whitespace-nowrap transition-all cursor-pointer select-none active:scale-[0.98] ${
                mobileEditorTab === 'form'
                  ? 'bg-white dark:bg-zinc-900 text-black dark:text-white shadow-xs'
                  : 'text-gray-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Data Entry</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileEditorTab('preview');
                requestAnimationFrame(() => {
                  setPreviewZoom(calculateFitZoom());
                });
              }}
              className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[clamp(0.72rem,3vw,0.85rem)] font-bold whitespace-nowrap transition-all cursor-pointer select-none active:scale-[0.98] ${
                mobileEditorTab === 'preview'
                  ? 'bg-white dark:bg-zinc-900 text-black dark:text-white shadow-xs'
                  : 'text-gray-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Preview (A4)</span>
            </button>
          </div>

          {/* Split Layout: Form Panel (Left) & Preview Panel (Right) */}
          <div ref={splitContainerRef} className="split-container relative">
            {/* LEFT FORM PANEL: Render on Desktop OR when Data Entry tab is active on mobile/tablet */}
            {(isDesktop || mobileEditorTab === 'form') && (
              <div
                className="form-panel no-print min-w-0"
                style={{
                  width: isDesktop ? `${leftPanelWidth}%` : '100%',
                  flex: isDesktop ? `0 0 ${leftPanelWidth}%` : 'none',
                  maxWidth: isDesktop ? `${leftPanelWidth}%` : '100%',
                }}
              >
              {(() => {
                const isSection1Complete =
                  Boolean(currentBill.billNumber) &&
                  Boolean((currentBill.date || '').trim()) &&
                  Boolean((currentBill.vehicleNumber || '').trim());
                const isSection2Complete = currentBill.trips
                  .slice(0, currentBill.visibleTrips)
                  .some(
                    (t) =>
                      t.enabled !== false &&
                      (Number(t.closingKm) > Number(t.startingKm) || Boolean((t.route || '').trim()))
                  );
                const canOpenSection2 = isSection1Complete;
                const canOpenSection3 = isSection1Complete && isSection2Complete;
                return (
                  <div className="space-y-4 min-w-0">
              {/* =========================================================================
                  SECTION 1: NON-TRIP RELATED CONTENTS (Bill Logistics & Parties)
              ========================================================================= */}
              <div className="form-section border-b-2 border-gray-200 dark:border-zinc-800 pb-4 mb-0 min-w-0">
                {/* Section 1 Collapsible Header */}
                <button
                  type="button"
                  onClick={() => setIsSection1Open((prev) => !prev)}
                  className="w-full flex items-start justify-between gap-2.5 text-left cursor-pointer group py-1"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className={`w-6 h-6 mt-0.5 rounded-md flex items-center justify-center font-bold text-xs shrink-0 ${
                      isSection1Complete
                        ? 'bg-emerald-600 text-white'
                        : 'bg-black text-white dark:bg-white dark:text-black'
                    }`}>
                      {isSection1Complete ? <Check className="w-3.5 h-3.5" /> : '1'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[clamp(0.78rem,3vw,0.9rem)] font-bold text-gray-900 dark:text-white m-0 leading-snug">
                        Section 1: Non-Trip Related Contents
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5 mb-0 leading-relaxed">
                        Bill metadata, vehicle registration, and party details
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400 whitespace-nowrap">
                      {currentBill.billNumber ? `Bill #${currentBill.billNumber}` : 'Non-Trip Data'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-500 dark:text-zinc-400 transition-transform duration-200 ${
                        isSection1Open ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </div>
                </button>

                {isSection1Open && (
                  <div className="mt-4 animate-in fade-in duration-150">

                {/* 3 Columns: Bill No, Bill Date, Vehicle No */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  {/* Bill No */}
                  <div className="form-group mb-0">
                    <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                      Bill No
                    </label>
                    <input
                      type="number"
                      value={currentBill.billNumber}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) =>
                        setCurrentBill({ ...currentBill, billNumber: parseInt(e.target.value) || 0 })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-bold font-mono shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                    />
                  </div>

                  {/* Bill Date with CustomDatePicker */}
                  <div className="form-group mb-0">
                    <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                      Date (DD-MM-YYYY)
                    </label>
                    <CustomDatePicker
                      value={currentBill.date}
                      onChange={(newDate) => setCurrentBill({ ...currentBill, date: newDate })}
                      placeholder="DD-MM-YYYY"
                    />
                  </div>

                  {/* Vehicle No - Strictly Dropdown, No Manual Entry */}
                  <div className="form-group mb-0">
                    <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                      Vehicle No
                    </label>
                    <div className="relative">
                      <select
                        value={currentBill.vehicleNumber}
                        onChange={(e) => setCurrentBill({ ...currentBill, vehicleNumber: e.target.value })}
                        className="w-full appearance-none px-3.5 py-2.5 pr-10 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-bold font-mono uppercase shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer"
                      >
                        {availableVehicles.map((v) => (
                          <option key={v.id} value={v.registrationNumber}>
                            {v.registrationNumber} {v.model ? `(${v.model})` : ''}
                          </option>
                        ))}
                        {!availableVehicles.some((v) => v.registrationNumber === 'TN 76 AK 1094') && (
                          <option value="TN 76 AK 1094">TN 76 AK 1094 (Ashok Leyland 1618)</option>
                        )}
                        {!availableVehicles.some((v) => v.registrationNumber === 'TN 99 E 8505') && (
                          <option value="TN 99 E 8505">TN 99 E 8505 (Eicher Pro 3019)</option>
                        )}
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 dark:text-zinc-500">
                        <ChevronDown className="w-4 h-4 stroke-[2.25]" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Parties: Consignor (Fixed) and Consignee (Editable with Dropdown & Manual Override) */}
                <div className="space-y-3 pt-3 border-t border-gray-100 dark:border-zinc-800">
                  {/* CONSIGNOR (FROM) - Non-editable card */}
                  <div className="p-3 rounded-xl border border-gray-200 dark:border-zinc-800 bg-gray-50/70 dark:bg-zinc-900/40">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                        CONSIGNOR (FROM)
                      </span>
                      <span className="text-[10px] font-medium text-gray-400 dark:text-zinc-500 italic">
                        Standard Non-Editable
                      </span>
                    </div>
                    <p className="font-bold uppercase text-xs text-gray-900 dark:text-zinc-100">
                      VENKATESHWARA HATCHERIES PVT LTD.
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-zinc-400 uppercase font-medium mt-0.5">
                      NELLAKOTTAI HATCHERIES, DINDUGUL DT. TN.
                    </p>
                    <p className="text-[11px] font-mono font-medium text-gray-700 dark:text-zinc-300 mt-0.5">
                      GST: 33AAACV7247H1ZB
                    </p>
                  </div>

                  {/* CONSIGNEE (TO) - The only new editable entity in Section 1 */}
                  <div className="p-3.5 rounded-xl border-2 border-blue-200 dark:border-blue-900/60 bg-blue-50/30 dark:bg-blue-950/20 transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                          CONSIGNEE (TO)
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/80 dark:text-blue-200">
                          Editable
                        </span>
                      </div>

                      {/* Manual Override Switch Toggle (same style as Toll & Kerala RTO) */}
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded transition-colors duration-200 ${
                            currentBill.consigneeOverride
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                              : 'bg-gray-100 text-gray-400 dark:bg-zinc-800 dark:text-zinc-500'
                          }`}
                        >
                          {currentBill.consigneeOverride ? 'Manual On' : 'Disabled'}
                        </span>
                        <button
                          type="button"
                          id="consigneeOverrideToggleBtn"
                          role="switch"
                          aria-checked={Boolean(currentBill.consigneeOverride)}
                          onClick={() => {
                            const isOverride = !Boolean(currentBill.consigneeOverride);
                            setCurrentBill({
                              ...currentBill,
                              consigneeOverride: isOverride,
                              consigneePreset: isOverride ? 'custom' : (currentBill.consigneePreset || 'broiler_branch'),
                            });
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 select-none ${
                            currentBill.consigneeOverride
                              ? 'bg-blue-600 dark:bg-blue-500'
                              : 'bg-gray-300 dark:bg-zinc-700'
                          }`}
                        >
                          <span className="sr-only">Toggle Manual Override</span>
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              currentBill.consigneeOverride ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Preset Dropdown */}
                    <div className="mb-2.5" ref={consigneeDropdownRef}>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-zinc-400 mb-1.5">
                        Select Consignee TO Template (Full Text / Edit / Add):
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setConsigneeDropdownOpen((prev) => !prev)}
                          className="w-full flex items-start justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-xs sm:text-sm font-medium shadow-xs hover:border-blue-400 focus:outline-none focus:border-blue-600 transition-all cursor-pointer text-left"
                        >
                          <div className="space-y-0.5 whitespace-normal break-words leading-snug">
                            {currentBill.consigneeOverride ? (
                              <span className="font-bold text-amber-700 dark:text-amber-300">
                                Manual / Custom Details: {currentBill.consigneeName || 'Type below'}
                              </span>
                            ) : (() => {
                              const activePreset = consigneePresets.find((p) => p.id === (currentBill.consigneePreset || 'broiler_branch'));
                              if (activePreset && activePreset.id !== 'custom') {
                                return (
                                  <>
                                    <div className="font-bold text-gray-900 dark:text-zinc-100">{activePreset.label}</div>
                                    <div className="text-[11px] text-gray-600 dark:text-zinc-400">
                                      {activePreset.name} &bull; {activePreset.address} {activePreset.gst ? `(${activePreset.gst})` : ''}
                                    </div>
                                  </>
                                );
                              }
                              return (
                                <>
                                  <div className="font-bold text-gray-900 dark:text-zinc-100">
                                    {currentBill.consigneeName || 'Select Consignee Template...'}
                                  </div>
                                  {(currentBill.consigneeAddress || currentBill.consigneeGst) && (
                                    <div className="text-[11px] text-gray-600 dark:text-zinc-400">
                                      {currentBill.consigneeAddress}
                                      {currentBill.consigneeAddress && currentBill.consigneeGst ? ' • ' : ''}
                                      {currentBill.consigneeGst ? `GST: ${currentBill.consigneeGst}` : ''}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                          <ChevronDown className={`w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400 transition-transform ${consigneeDropdownOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {consigneeDropdownOpen && (
                          <div className="absolute left-0 right-0 top-full mt-1.5 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 space-y-2 max-h-[420px] overflow-y-auto">
                            {/* Saved Full-Text Templates */}
                            <div className="space-y-1.5">
                              {consigneePresets.map((p) => {
                                const isSelected = !currentBill.consigneeOverride && (currentBill.consigneePreset || 'broiler_branch') === p.id;
                                const isEditingThis = editingConsigneePresetId === p.id;

                                if (isEditingThis) {
                                  return (
                                    <div key={p.id} className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-800 space-y-2 text-xs">
                                      <input
                                        type="text"
                                        placeholder="Template Title / Label"
                                        value={editPresetDraft.label}
                                        onChange={(e) => setEditPresetDraft({ ...editPresetDraft, label: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 font-bold"
                                      />
                                      <input
                                        type="text"
                                        placeholder="Consignee Name"
                                        value={editPresetDraft.name}
                                        onChange={(e) => setEditPresetDraft({ ...editPresetDraft, name: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 uppercase"
                                      />
                                      <input
                                        type="text"
                                        placeholder="Address / Branch"
                                        value={editPresetDraft.address}
                                        onChange={(e) => setEditPresetDraft({ ...editPresetDraft, address: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 uppercase"
                                      />
                                      <input
                                        type="text"
                                        placeholder="GST Number"
                                        value={editPresetDraft.gst}
                                        onChange={(e) => setEditPresetDraft({ ...editPresetDraft, gst: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 font-mono"
                                      />
                                      <div className="flex justify-end gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setEditingConsigneePresetId(null)}
                                          className="px-2.5 py-1 rounded-lg text-gray-600 dark:text-zinc-300 hover:bg-gray-200 dark:hover:bg-zinc-800 cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          onClick={handleSaveEditedConsigneeTemplate}
                                          className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 cursor-pointer"
                                        >
                                          Save Template
                                        </button>
                                      </div>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={p.id}
                                    onClick={() => {
                                      setCurrentBill({
                                        ...currentBill,
                                        consigneePreset: p.id,
                                        consigneeName: p.name,
                                        consigneeAddress: p.address,
                                        consigneeGst: p.gst,
                                        consigneeOverride: false,
                                      });
                                      setConsigneeDropdownOpen(false);
                                    }}
                                    className={`flex items-start justify-between gap-2 p-2.5 rounded-xl cursor-pointer transition-colors border ${
                                      isSelected
                                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100'
                                        : 'border-transparent hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-800 dark:text-zinc-200'
                                    }`}
                                  >
                                    <div className="space-y-0.5 text-xs whitespace-normal break-words leading-snug flex-1">
                                      <div className="font-bold flex items-center gap-1.5">
                                        <span>{p.label}</span>
                                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                                      </div>
                                      <div className="text-[11px] font-semibold text-gray-700 dark:text-zinc-300">{p.name}</div>
                                      <div className="text-[11px] text-gray-500 dark:text-zinc-400">{p.address}</div>
                                      {p.gst && (
                                        <div className="text-[10px] font-mono text-gray-500 dark:text-zinc-400">GST: {p.gst}</div>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingConsigneePresetId(p.id);
                                          setEditPresetDraft({ ...p });
                                        }}
                                        title="Edit template"
                                        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-950/60 cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteConsigneeTemplate(p.id)}
                                        title="Delete template"
                                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Manual Override Option */}
                            <div
                              onClick={() => {
                                setCurrentBill({
                                  ...currentBill,
                                  consigneePreset: 'custom',
                                  consigneeOverride: true,
                                });
                                setConsigneeDropdownOpen(false);
                              }}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer border-t border-gray-100 dark:border-zinc-800 pt-2.5 ${
                                currentBill.consigneeOverride
                                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                                  : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <span>Manual / Custom Entry (Type One-Off Details)</span>
                              {currentBill.consigneeOverride && <Check className="w-3.5 h-3.5" />}
                            </div>

                            {/* Add New Template Inline Form */}
                            {isAddingConsigneePreset ? (
                              <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 space-y-2 text-xs">
                                <div className="font-bold text-emerald-800 dark:text-emerald-300">Create New Consignee Template</div>
                                <input
                                  type="text"
                                  placeholder="Template Label (e.g. Hatchery - Salem)"
                                  value={newPresetDraft.label}
                                  onChange={(e) => setNewPresetDraft({ ...newPresetDraft, label: e.target.value })}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 font-semibold"
                                />
                                <input
                                  type="text"
                                  placeholder="Consignee / Company Name *"
                                  value={newPresetDraft.name}
                                  onChange={(e) => setNewPresetDraft({ ...newPresetDraft, name: e.target.value })}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 uppercase"
                                />
                                <input
                                  type="text"
                                  placeholder="Address / Branch *"
                                  value={newPresetDraft.address}
                                  onChange={(e) => setNewPresetDraft({ ...newPresetDraft, address: e.target.value })}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 uppercase"
                                />
                                <input
                                  type="text"
                                  placeholder="GST Number (Optional)"
                                  value={newPresetDraft.gst}
                                  onChange={(e) => setNewPresetDraft({ ...newPresetDraft, gst: e.target.value })}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 font-mono"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setIsAddingConsigneePreset(false)}
                                    className="px-2.5 py-1 rounded-lg text-gray-600 dark:text-zinc-300 hover:bg-gray-200 dark:hover:bg-zinc-800 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCreateConsigneeTemplate(newPresetDraft)}
                                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer"
                                  >
                                    Save &amp; Select
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setIsAddingConsigneePreset(true)}
                                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-xs font-bold cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add New Consignee Template</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* When IN manual override mode: Text editable inputs */}
                    {currentBill.consigneeOverride && (
                      <div className="space-y-3 mt-3 pt-3 border-t border-blue-200/80 dark:border-blue-900/50 animate-in fade-in duration-150">
                        <div>
                          <label className="block text-[11px] font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                            Consignee Name:
                          </label>
                          <input
                            type="text"
                            value={currentBill.consigneeName ?? 'VENKATESHWARA HATCHERIES PVT LTD.'}
                            onChange={(e) =>
                              setCurrentBill({ ...currentBill, consigneeName: e.target.value.toUpperCase() })
                            }
                            placeholder="e.g. VENKATESHWARA HATCHERIES PVT LTD."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-bold uppercase shadow-xs hover:border-blue-400 dark:hover:border-blue-700 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                            Branch / Delivery Address:
                          </label>
                          <input
                            type="text"
                            value={currentBill.consigneeAddress ?? 'BROILER BRANCH, TN, KA, AP & KL'}
                            onChange={(e) =>
                              setCurrentBill({ ...currentBill, consigneeAddress: e.target.value.toUpperCase() })
                            }
                            placeholder="e.g. BROILER BRANCH, TN, KA, AP & KL"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-medium uppercase shadow-xs hover:border-blue-400 dark:hover:border-blue-700 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                            GST Number / Branch Code:
                          </label>
                          <input
                            type="text"
                            value={currentBill.consigneeGst ?? '33AAACV7247H1ZB (Nilakkottai)'}
                            onChange={(e) =>
                              setCurrentBill({ ...currentBill, consigneeGst: e.target.value })
                            }
                            placeholder="e.g. 33AAACV7247H1ZB (Nilakkottai)"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-mono font-medium shadow-xs hover:border-blue-400 dark:hover:border-blue-700 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15 transition-all"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              handleCreateConsigneeTemplate({
                                label: `${currentBill.consigneeName || 'Template'} - ${currentBill.consigneeAddress || ''}`.trim(),
                                name: currentBill.consigneeName || '',
                                address: currentBill.consigneeAddress || '',
                                gst: currentBill.consigneeGst || '',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save as Reusable Template</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Progressive Next Step Button */}
                <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-gray-500 dark:text-zinc-400">
                    {isSection1Complete
                      ? 'Section 1 complete. You can proceed to Section 2.'
                      : 'Fill Bill No, Date, and Vehicle No to unlock Section 2.'}
                  </span>
                  <button
                    type="button"
                    disabled={!isSection1Complete}
                    onClick={() => {
                      setIsSection1Open(false);
                      setIsSection2Open(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Continue to Section 2</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                  </div>
                )}
              </div>

              {/* =========================================================================
                  SECTION 2: TRIP RELATED CONTENTS (Trips, DC, KMs, Toll, Charges)
              ========================================================================= */}
              <div className="form-section border-b-2 border-gray-200 dark:border-zinc-800 pb-4 mb-0 min-w-0">
                {/* Section 2 Collapsible Header */}
                <button
                  type="button"
                  disabled={!canOpenSection2}
                  onClick={() => canOpenSection2 && setIsSection2Open((prev) => !prev)}
                  className={`w-full flex items-start justify-between gap-2.5 text-left py-1 ${
                    canOpenSection2 ? 'cursor-pointer group' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className={`w-6 h-6 mt-0.5 rounded-md flex items-center justify-center font-bold text-xs shrink-0 ${
                      isSection2Complete
                        ? 'bg-emerald-600 text-white'
                        : 'bg-black text-white dark:bg-white dark:text-black'
                    }`}>
                      {isSection2Complete ? <Check className="w-3.5 h-3.5" /> : '2'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[clamp(0.78rem,3vw,0.9rem)] font-bold text-gray-900 dark:text-white m-0 leading-snug">
                        Section 2: Trip Related Contents
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5 mb-0 leading-relaxed">
                        {canOpenSection2
                          ? 'Global rate, trip records, route log, distance calculation, and toll'
                          : 'Complete Section 1 first to enter trip details'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300 whitespace-nowrap">
                      {canOpenSection2 ? `Trips (${currentBill.visibleTrips}/6)` : 'Locked'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-500 dark:text-zinc-400 transition-transform duration-200 ${
                        isSection2Open && canOpenSection2 ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </div>
                </button>

                {isSection2Open && canOpenSection2 && (
                  <div className="mt-4 animate-in fade-in duration-150">
                    {/* Global Bill Rate Control */}
                    <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/50 mb-4 flex flex-col gap-2.5 min-w-0">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-blue-900 dark:text-blue-200">
                          Global Trip Rate (₹/KM)
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-zinc-400 leading-relaxed">
                          Applies to all trips in this bill unless Manual Rate is enabled for a trip
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          step="0.01"
                          value={globalRateInput}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            const valStr = e.target.value;
                            setGlobalRateInput(valStr);
                            const parsed = parseFloat(valStr);
                            if (Number.isFinite(parsed) && parsed >= 0) {
                              setCurrentBill((prev) => ({
                                ...prev,
                                trips: prev.trips.map((t) =>
                                  t.manualRateEnabled ? t : { ...t, rate: parsed }
                                ),
                              }));
                            }
                          }}
                          className="w-24 sm:w-28 px-3 py-1.5 rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = parseFloat(globalRateInput);
                            if (!Number.isFinite(parsed) || parsed < 0) return;
                            setCurrentBill((prev) => ({
                              ...prev,
                              trips: prev.trips.map((t) => ({
                                ...t,
                                rate: parsed,
                                manualRateEnabled: false,
                              })),
                            }));
                          }}
                          title="Apply this rate to all trips in this invoice only"
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                        >
                          Apply to This Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = parseFloat(globalRateInput);
                            if (!Number.isFinite(parsed) || parsed < 0) return;
                            setConfirmUpcomingRateOpen(true);
                          }}
                          title="Apply to this invoice and save for all upcoming new invoices"
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer ${
                            defaultRateSavedFeedback
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                          }`}
                        >
                          {defaultRateSavedFeedback ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Saved for Upcoming Invoices</span>
                            </>
                          ) : (
                            <>
                              <Save className="w-3.5 h-3.5" />
                              <span>Apply to This &amp; Upcoming Invoices</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                {/* Redesigned Trip Selector Tabs Bar */}
                <div className="p-2 rounded-xl bg-gray-100/90 dark:bg-zinc-800/80 border border-gray-200 dark:border-zinc-700/60 mb-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {currentBill.trips.slice(0, currentBill.visibleTrips).map((trip, idx) => {
                      const isCurrentActive = trip.id === currentBill.activeTrip;
                      const isTripOne = idx === 0;

                      return (
                        <div
                          key={trip.id}
                          className={`
                            relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all select-none
                            ${
                              isCurrentActive
                                ? 'bg-black text-white dark:bg-white dark:text-black font-bold shadow-sm'
                                : 'bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800/90 border border-gray-200 dark:border-zinc-700/60 font-medium'
                            }
                          `}
                        >
                          <button
                            type="button"
                            onClick={() => setCurrentBill({ ...currentBill, activeTrip: trip.id })}
                            className="cursor-pointer font-inherit flex items-center gap-1"
                          >
                            <span>Trip {idx + 1}</span>
                            {trip.driverName ? (
                              <span className="opacity-75 text-[10px] font-normal truncate max-w-[85px]">
                                ({trip.driverName})
                              </span>
                            ) : null}
                          </button>

                          {/* 3-dots Menu Button */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTripMenu(e, idx, trip)}
                            title={`Trip ${idx + 1} Options`}
                            className={`
                              p-0.5 rounded-full transition-colors cursor-pointer flex items-center justify-center
                              ${
                                activeTripMenu?.trip.id === trip.id
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : isCurrentActive
                                  ? 'text-white/80 hover:text-white hover:bg-white/20 dark:text-black/80 dark:hover:text-black dark:hover:bg-black/10'
                                  : 'text-gray-400 hover:text-gray-700 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800'
                              }
                            `}
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    {/* Add Trip Button capped strictly at 6 trips */}
                    {currentBill.visibleTrips < 6 ? (
                      <button
                        type="button"
                        onClick={addTrip}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all select-none cursor-pointer"
                        title="Add new trip (Max 6 trips)"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Trip</span>
                      </button>
                    ) : (
                      <span
                        className="text-[11px] font-semibold text-gray-400 dark:text-zinc-500 px-2.5 py-1 bg-gray-200/60 dark:bg-zinc-800/80 rounded-lg border border-gray-300/60 dark:border-zinc-700/60 select-none"
                        title="Maximum 6 trips limit reached"
                      >
                        Max 6 Trips
                      </span>
                    )}
                  </div>

                  {/* Bill Driver Salaries Live Summary Bar */}
                  {billDriverSummaries.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-gray-200/80 dark:border-zinc-700/60 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-gray-700 dark:text-zinc-300 flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Driver Salaries:</span>
                      </span>
                      {billDriverSummaries.map((s) => (
                        <span
                          key={s.name}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 font-mono text-[11px]"
                        >
                          <span className="font-semibold text-gray-900 dark:text-zinc-100">{s.name}:</span>
                          <span className="text-gray-600 dark:text-zinc-400">{s.totalKm} KM</span>
                          <span className="font-bold text-blue-700 dark:text-blue-300">₹{Math.round(s.totalSalary).toLocaleString('en-IN')}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Trip Reordering Controls */}
                  {currentBill.visibleTrips > 1 && (
                    <div className="mt-2.5 pt-2 border-t border-gray-200/70 dark:border-zinc-700/60 flex items-center justify-between text-xs text-gray-500 dark:text-zinc-400">
                      <span className="font-medium text-[11px]">
                        Reorder Trip {currentBill.activeTrip}:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={currentBill.activeTrip <= 1}
                          onClick={() => moveTrip(currentBill.activeTrip - 1, 'left')}
                          className={`
                            inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-all
                            ${
                              currentBill.activeTrip <= 1
                                ? 'opacity-40 cursor-not-allowed text-gray-400'
                                : 'bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer'
                            }
                          `}
                          title="Move this trip earlier in sequence"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Move Earlier</span>
                        </button>

                        <button
                          type="button"
                          disabled={currentBill.activeTrip >= currentBill.visibleTrips}
                          onClick={() => moveTrip(currentBill.activeTrip - 1, 'right')}
                          className={`
                            inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-all
                            ${
                              currentBill.activeTrip >= currentBill.visibleTrips
                                ? 'opacity-40 cursor-not-allowed text-gray-400'
                                : 'bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer'
                            }
                          `}
                          title="Move this trip later in sequence"
                        >
                          <span>Move Later</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Active Trip Details with CustomDatePicker for Trip Date */}
                <div className="trip-details space-y-3">
                  <div className="form-group mb-0">
                    <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                      Date (DD-MM-YYYY)
                    </label>
                    <CustomDatePicker
                      value={activeTrip.date}
                      onChange={(newDate) => updateActiveTripField('date', newDate)}
                      placeholder="DD-MM-YYYY"
                    />
                  </div>

                  <div className="form-group mb-0">
                    <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                      DC No
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 1024"
                      value={activeTrip.dcNo}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => updateActiveTripField('dcNo', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono text-sm font-semibold shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                    />
                  </div>

                  {/* Particulars & Quantity in 2-Column Responsive Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Particulars - Editable Dropdown matching Invoice Page Style */}
                    <div className="form-group mb-0">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                        Particulars
                      </label>
                      <EditableSelectDropdown
                        value={
                          particularsList.some((p) => p.toLowerCase() === (activeTrip.itemName || '').toLowerCase())
                            ? activeTrip.itemName
                            : ''
                        }
                        options={particularsList}
                        onChange={(val) => selectParticular(val)}
                        title="Select Particulars"
                        placeholder="Select Particulars"
                        addPlaceholder="New particular name..."
                        allowClear={true}
                        onAddOption={(item) => setParticularsList(addStoredParticular(item.toUpperCase()))}
                        onEditOption={(oldItem, newItem) => setParticularsList(editStoredParticular(oldItem, newItem.toUpperCase()))}
                        onDeleteOption={(item) => setParticularsList(deleteStoredParticular(item))}
                        extraOption={{
                          label: 'OTHER (Custom)',
                          isSelected:
                            Boolean(activeTrip.itemName) &&
                            !particularsList.some((p) => p.toLowerCase() === (activeTrip.itemName || '').toLowerCase()),
                          onSelect: () => selectParticular('OTHER'),
                        }}
                      />

                      {/* When OTHER is selected: show manual text entry */}
                      {((Boolean(activeTrip.itemName) &&
                        !particularsList.some((p) => p.toLowerCase() === (activeTrip.itemName || '').toLowerCase())) ||
                        activeTrip.itemName === 'OTHER') && (
                        <div className="mt-2 animate-in fade-in duration-150">
                          <label className="text-[11px] font-semibold text-gray-600 dark:text-zinc-400 mb-1 block">
                            Custom Particular Name:
                          </label>
                          <input
                            type="text"
                            placeholder="Type custom item (e.g. FEED, MANURE)"
                            value={activeTrip.itemName === 'OTHER' ? '' : activeTrip.itemName}
                            onChange={(e) => {
                              const customVal = e.target.value.toUpperCase();
                              updateActiveTripField('itemName', customVal || 'OTHER');
                            }}
                            className="w-full px-3.5 py-2 rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-semibold uppercase shadow-xs focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                          />
                        </div>
                      )}
                    </div>

                    {/* Quantity - Disabled until Particulars is selected */}
                    <div className="form-group mb-0">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                        Quantity
                      </label>
                      <input
                        type="number"
                        placeholder={
                          activeTrip.itemName && activeTrip.itemName.trim() !== ''
                            ? 'Enter quantity'
                            : 'Select particulars first'
                        }
                        value={activeTrip.itemQuantity || ''}
                        disabled={!activeTrip.itemName || activeTrip.itemName.trim() === ''}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => updateActiveTripField('itemQuantity', e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-all shadow-xs ${
                          !activeTrip.itemName || activeTrip.itemName.trim() === ''
                            ? 'bg-gray-100/70 dark:bg-zinc-900/40 border-dashed border-gray-300 dark:border-zinc-800 text-gray-400 dark:text-zinc-500 cursor-not-allowed select-none'
                            : 'bg-white dark:bg-zinc-900 border-gray-300 dark:border-zinc-700 text-gray-900 dark:text-zinc-100 hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10'
                        }`}
                      />
                      {(!activeTrip.itemName || activeTrip.itemName.trim() === '') && (
                        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                          Select a particular first to enter quantity.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Driver Dropdown - Dynamic from Drivers module, no hardcoded entries */}
                  <div className="form-group mb-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300">
                        Driver
                      </label>
                      <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                        {availableDrivers.length} drivers available
                      </span>
                    </div>
                    <div className="relative">
                      <select
                        value={
                          activeTrip.driverId
                            ? (availableDrivers.find((d) => d.id === activeTrip.driverId)?.id || activeTrip.driverId)
                            : activeTrip.driverName
                            ? (availableDrivers.find((d) => d.name.toLowerCase() === activeTrip.driverName?.toLowerCase())?.id || activeTrip.driverName)
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            updateActiveTripFields({
                              driverId: '',
                              driverName: '',
                              driverRate: 0,
                            });
                            return;
                          }
                          const sel = availableDrivers.find((d) => d.id === val || d.name === val);
                          const dName = sel ? sel.name : val;
                          const dRate = sel && Number(sel.ratePerKm) > 0 ? Number(sel.ratePerKm) : (activeTrip.driverRate || 2.50);
                          updateActiveTripFields({
                            driverId: sel ? sel.id : val,
                            driverName: dName,
                            driverRate: dRate,
                          });
                        }}
                        className="w-full appearance-none px-3.5 py-2.5 pr-10 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-medium shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer"
                      >
                        <option value="">Select driver</option>
                        {availableDrivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} {d.ratePerKm > 0 ? `(₹${d.ratePerKm.toFixed(2)}/km)` : ''}
                          </option>
                        ))}
                        {activeTrip.driverName && !availableDrivers.some((d) => d.id === activeTrip.driverId || d.name.toLowerCase() === activeTrip.driverName?.toLowerCase()) && (
                          <option value={activeTrip.driverId || activeTrip.driverName}>
                            {activeTrip.driverName}
                          </option>
                        )}
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 dark:text-zinc-500">
                        <ChevronDown className="w-4 h-4 stroke-[2.25]" />
                      </div>
                    </div>

                    {/* Driver Rate per KM (editable) & Trip Salary Live Display */}
                    {(activeTrip.driverId || activeTrip.driverName) && (
                      <div className="mt-2.5 p-2.5 rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-gray-700 dark:text-zinc-300">Rate (₹/KM):</span>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="2.50"
                            value={activeTrip.driverRate !== undefined ? activeTrip.driverRate : ''}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => updateActiveTripField('driverRate', parseFloat(e.target.value) || 0)}
                            className="w-24 px-2 py-1 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono font-bold text-xs focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[11px] sm:text-xs">
                          <span className="text-gray-500 dark:text-zinc-400">Driver Salary:</span>
                          <span className="font-bold text-blue-700 dark:text-blue-300">
                            {activeRunningKm} KM × ₹{Number(activeTrip.driverRate || 0).toFixed(2)} = ₹
                            {Math.round(activeRunningKm * (Number(activeTrip.driverRate) || 0)).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Place Tags & Progressive Reveal Search across all India */}
                  <div className="form-group relative mb-0">
                    <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                      Place / Route (All India Search & Custom Entry)
                    </label>
                    {/* Selected place tags */}
                    <div className="flex flex-wrap gap-1.5 mb-2 min-h-[1.5rem]">
                      {(activeTrip.route || '')
                        .split(',')
                        .map((p) => p.trim())
                        .filter(Boolean)
                        .map((place) => (
                          <div
                            key={place}
                            className="inline-flex items-center gap-1.5 bg-blue-100 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 px-2.5 py-0.5 rounded-full text-xs font-semibold text-blue-900 dark:text-blue-300"
                          >
                            <span>{place}</span>
                            <button
                              type="button"
                              onClick={() => removePlace(place)}
                              className="text-blue-800 dark:text-blue-300 hover:text-blue-950 dark:hover:text-blue-100 font-bold ml-1 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                    </div>

                    <div className="relative flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Search any Indian city/town or type custom place & save"
                        value={placeSearchInput}
                        onChange={(e) => {
                          setPlaceSearchInput(e.target.value);
                          setPlaceDropdownOpen(true);
                        }}
                        onFocus={() => {
                          if (placeSearchInput.trim()) setPlaceDropdownOpen(true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (placeSearchInput.trim()) {
                              selectPlace(placeSearchInput.trim(), true);
                            }
                          }
                        }}
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-medium shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                      />
                      {placeSearchInput.trim() && (
                        <button
                          type="button"
                          onClick={() => selectPlace(placeSearchInput.trim(), true)}
                          className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Save &amp; Add</span>
                        </button>
                      )}
                    </div>

                    {/* Progressive Reveal Places dropdown */}
                    {placeDropdownOpen && placeSearchInput.trim() && (
                      <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-xl shadow-xl max-h-60 overflow-y-auto z-30 p-1.5 space-y-0.5">
                        {/* Always allow saving & adding whatever user typed as a custom place */}
                        <div
                          onClick={() => selectPlace(placeSearchInput.trim(), true)}
                          className="px-3 py-2 cursor-pointer bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 rounded-lg text-xs font-bold flex items-center justify-between transition-colors mb-1"
                        >
                          <span>+ Save &amp; Add &quot;{placeSearchInput.trim()}&quot; for future trips</span>
                          <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-200/80 dark:bg-blue-800 text-blue-900 dark:text-blue-100 font-mono">
                            Save Place
                          </span>
                        </div>

                        {placeResults.map((place) => {
                          const isSavedCustom = place.state === 'Saved Place';
                          return (
                            <div
                              key={`${place.name}-${place.state || ''}`}
                              onClick={() => selectPlace(place.name)}
                              className="px-3 py-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-lg text-xs font-semibold text-gray-900 dark:text-zinc-100 transition-colors flex items-center justify-between gap-2"
                            >
                              <span className="truncate">{place.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {place.state && (
                                  <span
                                    className={`text-[10px] font-normal px-1.5 py-0.5 rounded ${
                                      isSavedCustom
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold'
                                        : 'text-gray-400 dark:text-zinc-500'
                                    }`}
                                  >
                                    {place.state}
                                  </span>
                                )}
                                {isSavedCustom && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const renamed = window.prompt('Edit saved place name:', place.name);
                                        if (renamed && renamed.trim()) {
                                          editCustomIndianPlace(place.name, renamed.trim());
                                          setPlaceResults(searchIndianPlaces(placeSearchInput));
                                        }
                                      }}
                                      title="Edit saved place"
                                      className="p-1 text-gray-500 hover:text-blue-600 rounded hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        deleteCustomIndianPlace(place.name);
                                        setPlaceResults(searchIndianPlaces(placeSearchInput));
                                      }}
                                      title="Delete saved place"
                                      className="p-1 text-gray-500 hover:text-red-600 rounded hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Starting & Closing KM in 2-Column Responsive Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="form-group mb-0">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                        Starting KM
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 300414"
                        value={activeTrip.startingKm}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => updateActiveTripField('startingKm', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono text-sm font-semibold shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                      />
                    </div>

                    <div className="form-group mb-0">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                        Closing KM
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 301394"
                        value={activeTrip.closingKm}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => updateActiveTripField('closingKm', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono text-sm font-semibold shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                      />
                    </div>
                  </div>

                  {/* Rate (₹/KM) in its own full-width row */}
                  <div className="form-group mb-0 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300">
                        Rate (₹/KM)
                      </label>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded ${
                            activeTrip.manualRateEnabled
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                              : 'bg-gray-100 text-gray-400 dark:bg-zinc-800 dark:text-zinc-500'
                          }`}
                        >
                          {activeTrip.manualRateEnabled ? 'Manual' : 'Global'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(activeTrip.manualRateEnabled)}
                          onClick={() => {
                            const nextManual = !Boolean(activeTrip.manualRateEnabled);
                            setCurrentBill((prev) => ({
                              ...prev,
                              trips: prev.trips.map((t) =>
                                t.id === activeTrip.id
                                  ? {
                                      ...t,
                                      manualRateEnabled: nextManual,
                                      rate: nextManual ? t.rate : (parseFloat(globalRateInput) || t.rate),
                                    }
                                  : t
                              ),
                            }));
                          }}
                          title="Toggle Manual Rate Override for this trip"
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none select-none ${
                            activeTrip.manualRateEnabled
                              ? 'bg-blue-600 dark:bg-blue-500'
                              : 'bg-gray-300 dark:bg-zinc-700'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              activeTrip.manualRateEnabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="20.27"
                      value={activeTrip.rate}
                      disabled={!activeTrip.manualRateEnabled}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => updateActiveTripField('rate', e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border font-mono text-sm font-semibold shadow-xs transition-all ${
                        activeTrip.manualRateEnabled
                          ? 'border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10'
                          : 'border-dashed border-gray-300 dark:border-zinc-800 bg-gray-50/80 dark:bg-zinc-900/40 text-gray-600 dark:text-zinc-400 cursor-not-allowed select-none'
                      }`}
                    />
                  </div>

                  {/* Running KM and Amount in 2-Column Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                    <div className="form-group mb-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300">
                          Running KM
                        </label>
                        <span className="text-[10px] font-bold text-gray-400 dark:text-zinc-500 uppercase">Auto</span>
                      </div>
                      <input
                        type="number"
                        value={activeRunningKm}
                        readOnly
                        className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-gray-300 dark:border-zinc-800 bg-gray-50/80 dark:bg-zinc-900/40 text-gray-700 dark:text-zinc-300 font-mono text-sm font-bold shadow-xs cursor-not-allowed select-none"
                      />
                    </div>

                    <div className="form-group mb-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300">
                          Amount (₹)
                        </label>
                        <span className="text-[10px] font-bold text-gray-400 dark:text-zinc-500 uppercase">Auto</span>
                      </div>
                      <input
                        type="number"
                        value={activeAmount.toFixed(2)}
                        readOnly
                        className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-gray-300 dark:border-zinc-800 bg-gray-50/80 dark:bg-zinc-900/40 text-gray-700 dark:text-zinc-300 font-mono text-sm font-bold shadow-xs cursor-not-allowed select-none"
                      />
                    </div>
                  </div>

                  {/* Toll Gate Toggle & Input (Always present, lightened font when disabled) */}
                  <div className="border-t border-gray-200 dark:border-zinc-800 pt-3 mt-4 transition-colors duration-200">
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="tollToggleBtn"
                          className={`m-0 text-sm font-semibold transition-colors duration-200 cursor-pointer select-none ${
                            activeTrip.tollEnabled
                              ? 'text-gray-900 dark:text-zinc-100'
                              : 'text-gray-400 dark:text-zinc-500 font-normal'
                          }`}
                        >
                          Toll Expense
                        </label>
                        <span
                          className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded transition-colors duration-200 ${
                            activeTrip.tollEnabled
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                              : 'bg-gray-100 text-gray-400 dark:bg-zinc-800 dark:text-zinc-500'
                          }`}
                        >
                          {activeTrip.tollEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>

                      {/* Modern Toggle Switch Button */}
                      <button
                        type="button"
                        id="tollToggleBtn"
                        role="switch"
                        aria-checked={activeTrip.tollEnabled}
                        onClick={() => updateActiveTripField('tollEnabled', !activeTrip.tollEnabled)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 select-none ${
                          activeTrip.tollEnabled
                            ? 'bg-blue-600 dark:bg-blue-500'
                            : 'bg-gray-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span className="sr-only">Toggle Toll Expense</span>
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                            activeTrip.tollEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toll Amount Input */}
                    <div className="form-group mb-0">
                      <label
                        className={`text-xs mb-1.5 block transition-colors duration-200 ${
                          activeTrip.tollEnabled
                            ? 'text-gray-700 dark:text-zinc-300 font-semibold'
                            : 'text-gray-400 dark:text-zinc-500 font-normal'
                        }`}
                      >
                        Toll Amount (₹)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={activeTrip.tollAmount || ''}
                        disabled={!activeTrip.tollEnabled}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => updateActiveTripField('tollAmount', e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono font-semibold transition-all shadow-xs ${
                          activeTrip.tollEnabled
                            ? 'bg-white dark:bg-zinc-900 border-gray-300 dark:border-zinc-700 text-gray-900 dark:text-zinc-100 hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10'
                            : 'bg-gray-50/80 dark:bg-zinc-900/40 border-dashed border-gray-200 dark:border-zinc-800/80 text-gray-400 dark:text-zinc-500 cursor-not-allowed select-none'
                        }`}
                      />
                      {!activeTrip.tollEnabled && (
                        <p className="mt-1 text-[11px] text-gray-400 dark:text-zinc-500 italic">
                          Toll expense is toggled off for this trip. Turn on the toggle above to enter an amount.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Progressive Next Step Button */}
                <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-gray-500 dark:text-zinc-400">
                    {isSection2Complete
                      ? 'Section 2 complete. Continue to Section 3 for charges & summary.'
                      : 'Enter trip route or KM reading to unlock Section 3.'}
                  </span>
                  <button
                    type="button"
                    disabled={!isSection2Complete}
                    onClick={() => {
                      setIsSection2Open(false);
                      setIsSection3Open(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Continue to Section 3</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                  </div>
                )}
              </div>

              {/* =========================================================================
                  SECTION 3: ADDITIONAL CHARGES, DIESEL RATE & RUPEES IN WORDS
              ========================================================================= */}
              <div className="form-section min-w-0">
                <button
                  type="button"
                  disabled={!canOpenSection3}
                  onClick={() => canOpenSection3 && setIsSection3Open((prev) => !prev)}
                  className={`w-full flex items-start justify-between gap-2.5 text-left py-1 ${
                    canOpenSection3 ? 'cursor-pointer group' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className={`w-6 h-6 mt-0.5 rounded-md flex items-center justify-center font-bold text-xs shrink-0 ${
                      canOpenSection3
                        ? 'bg-emerald-600 text-white'
                        : 'bg-black text-white dark:bg-white dark:text-black'
                    }`}>
                      {canOpenSection3 ? <Check className="w-3.5 h-3.5" /> : '3'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[clamp(0.78rem,3vw,0.9rem)] font-bold text-gray-900 dark:text-white m-0 leading-snug">
                        Section 3: Charges, Fuel &amp; Words
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5 mb-0 leading-relaxed">
                        {canOpenSection3
                          ? 'Kerala RTO checkpost, diesel average rate, and rupees in words'
                          : 'Complete Section 2 first to unlock charges & words'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400 whitespace-nowrap">
                      {!canOpenSection3 ? 'Locked' : currentBill.keralaRtoEnabled ? 'RTO On' : 'Summary'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-500 dark:text-zinc-400 transition-transform duration-200 ${
                        isSection3Open && canOpenSection3 ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </div>
                </button>

                {isSection3Open && canOpenSection3 && (
                  <div className="mt-4 space-y-4 animate-in fade-in duration-150">
              {/* KERALA RTO SECTION with Identical Toggle Button Style */}
              <div className="form-section">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="keralaRtoToggleBtn"
                      className={`m-0 text-sm font-semibold transition-colors duration-200 cursor-pointer select-none flex items-center gap-1.5 ${
                        currentBill.keralaRtoEnabled
                          ? 'text-gray-900 dark:text-zinc-100'
                          : 'text-gray-400 dark:text-zinc-500 font-normal'
                      }`}
                    >
                      <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>Kerala RTO Checkpost</span>
                    </label>
                    <span
                      className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded transition-colors duration-200 ${
                        currentBill.keralaRtoEnabled
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                          : 'bg-gray-100 text-gray-400 dark:bg-zinc-800 dark:text-zinc-500'
                      }`}
                    >
                      {currentBill.keralaRtoEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>

                  {/* Modern Toggle Switch Button (Identical to Toll Expense) */}
                  <button
                    type="button"
                    id="keralaRtoToggleBtn"
                    role="switch"
                    aria-checked={currentBill.keralaRtoEnabled}
                    onClick={() => {
                      const next = !currentBill.keralaRtoEnabled;
                      setCurrentBill({
                        ...currentBill,
                        keralaRtoEnabled: next,
                        keralaRtoMultiplier: next ? (currentBill.keralaRtoMultiplier || 1) : 0,
                      });
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 select-none ${
                      currentBill.keralaRtoEnabled
                        ? 'bg-blue-600 dark:bg-blue-500'
                        : 'bg-gray-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span className="sr-only">Toggle Kerala RTO Checkpost</span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        currentBill.keralaRtoEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {!currentBill.keralaRtoEnabled && (
                  <p className="mt-1 text-[11px] text-gray-400 dark:text-zinc-500 italic">
                    Kerala RTO checkpost is toggled off for this bill. Turn on the toggle above to enter checkpost trips.
                  </p>
                )}

                {currentBill.keralaRtoEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                    <div className="form-group mb-0">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                        Number of Trips
                      </label>
                      <div className="relative">
                        <select
                          value={currentBill.keralaRtoMultiplier || ''}
                          onChange={(e) => setCurrentBill({ ...currentBill, keralaRtoMultiplier: parseInt(e.target.value) || 0 })}
                          className="w-full appearance-none px-3.5 py-2.5 pr-10 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-medium shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer"
                        >
                          <option value="" disabled>Select</option>
                          <option value="1">1 Trip</option>
                          <option value="2">2 Trips</option>
                          <option value="3">3 Trips</option>
                          <option value="4">4 Trips</option>
                          <option value="5">5 Trips</option>
                          <option value="6">6 Trips</option>
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 dark:text-zinc-500">
                          <ChevronDown className="w-4 h-4 stroke-[2.25]" />
                        </div>
                      </div>
                    </div>

                    <div className="form-group mb-0">
                      <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                        Rate per Trip (₹)
                      </label>
                      <input
                        type="number"
                        placeholder="Enter amount per trip"
                        value={currentBill.keralaRtoAmount}
                        disabled={!currentBill.keralaRtoMultiplier}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => setCurrentBill({ ...currentBill, keralaRtoAmount: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 text-sm font-semibold shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* DIESEL AVERAGE RATE (lines 117-123) */}
              <div className="form-section">
                <h3 className="flex items-center gap-1.5">
                  <Fuel className="w-4 h-4 text-gray-700 dark:text-zinc-300 inline" />
                  <span>Diesel Average Rate</span>
                </h3>
                <div className="form-group mb-0">
                  <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5 block">
                    Rate (₹ per liter)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="93.38"
                    value={currentBill.dieselAvgRate}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setCurrentBill({ ...currentBill, dieselAvgRate: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono text-sm font-semibold shadow-xs hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                  />
                </div>
              </div>

              {/* RUPEES IN WORDS (lines 126-139) */}
              <div className="form-section">
                <h3 className="flex items-center gap-1.5">
                  <span className="font-bold text-sm">Tt</span>
                  <span>Rupees in Words</span>
                </h3>
                <div className="flex gap-4 mb-2.5 items-center text-xs font-semibold">
                  <label className="flex items-center gap-1.5 text-gray-800 dark:text-zinc-200 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="wordsMode"
                      value="auto"
                      checked={currentBill.rupeesInWordsMode === 'auto'}
                      onChange={() => setCurrentBill({ ...currentBill, rupeesInWordsMode: 'auto' })}
                      className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Auto Generated</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-gray-800 dark:text-zinc-200 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="wordsMode"
                      value="manual"
                      checked={currentBill.rupeesInWordsMode === 'manual'}
                      onChange={() => setCurrentBill({ ...currentBill, rupeesInWordsMode: 'manual' })}
                      className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Manual Override</span>
                  </label>
                </div>
                <div className="form-group mb-0">
                  <textarea
                    rows={2}
                    value={currentBill.rupeesInWordsText}
                    disabled={currentBill.rupeesInWordsMode === 'auto'}
                    onChange={(e) => setCurrentBill({ ...currentBill, rupeesInWordsText: e.target.value })}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-all shadow-xs ${
                      currentBill.rupeesInWordsMode === 'auto'
                        ? 'bg-gray-50/80 dark:bg-zinc-900/40 border-dashed border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-400 cursor-not-allowed select-none'
                        : 'bg-white dark:bg-zinc-900 border-gray-300 dark:border-zinc-700 text-gray-900 dark:text-zinc-100 hover:border-gray-400 dark:hover:border-zinc-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10'
                    }`}
                  />
                </div>
              </div>
                  </div>
                )}
              </div>
                  </div>
                );
              })()}
            </div>
            )}

            {/* DRAGGABLE ELASTIC SPLITTER GUTTER WITH PROMINENT VISUAL INDICATOR (Desktop Only) */}
            {isDesktop && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Drag to resize panels"
                aria-valuenow={Math.round(leftPanelWidth)}
                aria-valuemin={20}
                aria-valuemax={75}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    setLeftPanelWidth((w) => Math.max(20, w - 2));
                  } else if (e.key === 'ArrowRight') {
                    setLeftPanelWidth((w) => Math.min(75, w + 2));
                  }
                }}
                className={`no-print hidden lg:flex items-center justify-center relative cursor-col-resize select-none transition-colors z-30 group w-3 shrink-0 ${
                  isDragging
                    ? 'bg-blue-600 shadow-sm'
                    : 'bg-gray-200 dark:bg-zinc-800 hover:bg-blue-400 dark:hover:bg-blue-500'
                }`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onTouchStart={() => setIsDragging(true)}
                onDoubleClick={() => {
                  setLeftPanelWidth(38);
                  try {
                    localStorage.setItem('aus_invoice_splitter_width', '38');
                  } catch {}
                }}
                title="Drag to resize panels (Double-click to reset)"
                style={{ touchAction: 'none' }}
              >
                {/* Extended invisible touch/grab hitbox */}
                <div className="absolute inset-y-0 -left-2 -right-2 cursor-col-resize" />

                {/* Central Draggable Visual Indicator Handle Capsule */}
                <div
                  className={`absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-7 h-24 rounded-full border-2 flex flex-col items-center justify-center gap-1.5 shadow-lg transition-all duration-150 z-40 pointer-events-none ${
                    isDragging
                      ? 'bg-blue-600 border-blue-500 text-white shadow-blue-500/40 ring-4 ring-blue-500/25 scale-105'
                      : 'bg-white dark:bg-zinc-900 border-gray-300 dark:border-zinc-700 text-gray-600 dark:text-zinc-300 group-hover:border-blue-500 dark:group-hover:border-blue-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:shadow-xl group-hover:scale-105'
                  }`}
                >
                  <ChevronsLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <div className="flex flex-col gap-1 items-center">
                    <span className={`w-1 h-1 rounded-full ${isDragging ? 'bg-white' : 'bg-gray-400 dark:bg-zinc-500 group-hover:bg-blue-600 dark:group-hover:bg-blue-400'}`} />
                    <span className={`w-1 h-1 rounded-full ${isDragging ? 'bg-white' : 'bg-gray-400 dark:bg-zinc-500 group-hover:bg-blue-600 dark:group-hover:bg-blue-400'}`} />
                    <span className={`w-1 h-1 rounded-full ${isDragging ? 'bg-white' : 'bg-gray-400 dark:bg-zinc-500 group-hover:bg-blue-600 dark:group-hover:bg-blue-400'}`} />
                  </div>
                  <GripVertical className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </div>

                {/* Hover Tooltip Pill */}
                <div className="absolute top-1/2 -translate-y-1/2 left-8 px-2.5 py-1.5 rounded-lg bg-gray-900/95 text-white dark:bg-zinc-800/95 dark:text-white text-[11px] font-medium shadow-2xl opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap z-50 border border-white/10 flex items-center gap-1.5 translate-x-1 group-hover:translate-x-0">
                  <ChevronsLeftRight className="w-3 h-3 text-blue-400" />
                  <span>Drag to resize panels</span>
                </div>
              </div>
            )}

            {/* RIGHT PREVIEW PANEL: Render on Desktop OR when Preview tab is active on mobile/tablet */}
            {(isDesktop || mobileEditorTab === 'preview') && (
              <div
                ref={previewPanelRef}
                className="preview-panel"
                style={{
                  width: isDesktop ? `calc(${100 - leftPanelWidth}% - 12px)` : '100%',
                  flex: isDesktop ? `1 1 calc(${100 - leftPanelWidth}% - 12px)` : 'none',
                  maxWidth: isDesktop ? `calc(${100 - leftPanelWidth}% - 12px)` : '100%',
                }}
              >
              {/* Zoom & Fit Control Toolbar (Sticky at top of Preview Panel) */}
              <div className="no-print sticky top-0 z-30 mb-3 px-3 py-1.5 rounded-full bg-white/95 dark:bg-zinc-800/95 backdrop-blur-md border border-gray-200 dark:border-white/10 shadow-sm flex items-center gap-2 text-xs">
                <span className="font-semibold text-gray-700 dark:text-gray-300 px-1 hidden sm:inline">
                  Invoice Preview
                </span>
                <div className="h-3.5 w-px bg-gray-200 dark:bg-white/10 hidden sm:block" />
                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => Math.max(0.28, Number((z - 0.05).toFixed(2))))}
                  title="Zoom Out"
                  aria-label="Zoom Out"
                  className="p-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-600 dark:text-gray-300 cursor-pointer transition-colors"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] font-medium text-gray-600 dark:text-gray-300 min-w-[38px] text-center">
                  {Math.round(previewZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => Math.min(1.30, Number((z + 0.05).toFixed(2))))}
                  title="Zoom In"
                  aria-label="Zoom In"
                  className="p-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-600 dark:text-gray-300 cursor-pointer transition-colors"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <div className="h-3.5 w-px bg-gray-200 dark:bg-white/10" />
                <button
                  type="button"
                  onClick={() => setPreviewZoom(calculateFitZoom())}
                  title="Fit to Screen"
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer transition-colors flex items-center gap-1"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Fit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoom(1.0)}
                  title="Actual Size (100%)"
                  className="px-2 py-0.5 rounded text-[11px] font-medium hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-700 dark:text-gray-200 cursor-pointer transition-colors"
                >
                  100%
                </button>
              </div>

              {/* Scaling container for A4 sheet */}
              <div
                className="preview-scale-wrapper transition-all duration-150 flex flex-col items-center mx-auto"
                style={{
                  width: `${Math.round(794 * previewZoom)}px`,
                  minWidth: `${Math.round(794 * previewZoom)}px`,
                  maxWidth: '100%',
                  height: `${Math.round(1123 * previewZoom)}px`,
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    width: '794px',
                    minWidth: '794px',
                    height: '1123px',
                    transform: `scale(${previewZoom})`,
                    transformOrigin: 'top left',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                  }}
                >
                  {renderA4BillSheet(currentBill, 'previewContent')}
                </div>
              </div>
            </div>
            )}
          </div>

          {/* 3 Floating FABs in Vertical Stack with Smooth Open/Close Transition */}
          <div className="no-print fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3 select-none">
            <div
              aria-hidden={!fabOpen}
              className={`flex flex-col items-end gap-3 transition-all duration-300 ease-out origin-bottom ${
                fabOpen
                  ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
                  : 'opacity-0 translate-y-4 scale-95 pointer-events-none'
              }`}
            >
              {/* 1. TOP FAB: Save the invoice */}
              <div
                style={{ transitionDelay: fabOpen ? '80ms' : '0ms' }}
                className={`flex items-center gap-2.5 transition-all duration-200 ease-out ${
                  fabOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
              >
                <span className="bg-black text-white dark:bg-white dark:text-black text-xs font-semibold px-2.5 py-1 rounded-md shadow-md whitespace-nowrap">
                  {saving ? 'Saving...' : saveIndicator === 'saved' ? 'Saved' : 'Save Bill'}
                </span>
                <button
                  type="button"
                  onClick={handleSaveBill}
                  disabled={saving || !fabOpen}
                  tabIndex={fabOpen ? 0 : -1}
                  aria-label="Save Bill"
                  className={`w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 ${
                    saveIndicator === 'saved'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200'
                  }`}
                >
                  {saving ? (
                    <Loader2 className="w-5 h-5 animate-spin text-white dark:text-black" />
                  ) : saveIndicator === 'saved' ? (
                    <CheckCircle2 className="w-5 h-5 text-white" />
                  ) : (
                    <Save className="w-5 h-5 text-white dark:text-black" />
                  )}
                </button>
              </div>

              {/* 2. MIDDLE FAB: Prints */}
              <div
                style={{ transitionDelay: fabOpen ? '40ms' : '30ms' }}
                className={`flex items-center gap-2.5 transition-all duration-200 ease-out ${
                  fabOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
              >
                <span className="bg-black text-white dark:bg-white dark:text-black text-xs font-semibold px-2.5 py-1 rounded-md shadow-md whitespace-nowrap">
                  Print Bill
                </span>
                <button
                  type="button"
                  onClick={() => handlePrint()}
                  disabled={!fabOpen}
                  tabIndex={fabOpen ? 0 : -1}
                  aria-label="Print Bill"
                  className="w-12 h-12 rounded-full bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 shadow-lg flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95"
                >
                  <Printer className="w-5 h-5 text-white dark:text-black" />
                </button>
              </div>

              {/* 3. BOTTOM FAB: Takes to the invoice page */}
              <div
                style={{ transitionDelay: fabOpen ? '0ms' : '60ms' }}
                className={`flex items-center gap-2.5 transition-all duration-200 ease-out ${
                  fabOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
              >
                <span className="bg-black text-white dark:bg-white dark:text-black text-xs font-semibold px-2.5 py-1 rounded-md shadow-md whitespace-nowrap">
                  Back to Invoices
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.history.length > 1) {
                      window.history.back();
                    } else {
                      closeEditor();
                    }
                  }}
                  disabled={!fabOpen}
                  tabIndex={fabOpen ? 0 : -1}
                  aria-label="Back to Invoices"
                  className="w-12 h-12 rounded-full bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 shadow-lg flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-5 h-5 text-white dark:text-black" />
                </button>
              </div>
            </div>

            {/* Trigger Button: Click to toggle the 3 vertical FABs */}
            <button
              type="button"
              onClick={() => setFabOpen((prev) => !prev)}
              aria-label="Toggle Actions Menu"
              aria-expanded={fabOpen}
              className="w-14 h-14 rounded-full bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 shadow-2xl flex items-center justify-center active:scale-95 transition-all duration-300 cursor-pointer"
            >
              <Plus
                className={`w-6 h-6 text-white dark:text-black transition-transform duration-300 ease-out ${
                  fabOpen ? 'rotate-45' : 'rotate-0'
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {/* MOVE TRIP TO EXISTING INVOICE MODAL */}
      {tripToMove !== null && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 max-w-lg w-full shadow-2xl max-h-[92dvh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white m-0">
                    Move Trip {tripToMove.tripIndex + 1} to Existing Invoice
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400 m-0">
                    Transfer this trip details from Bill #{currentBill.billNumber || '(Current)'} to another invoice
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTripToMove(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Trip Preview Card */}
            <div className="mt-4 p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/60 border border-gray-200 dark:border-zinc-700/60 text-xs">
              <div className="font-semibold text-gray-700 dark:text-zinc-300 mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Trip {tripToMove.tripIndex + 1} Details to Transfer:</span>
                </span>
                <span className="font-mono text-[11px] text-gray-500">
                  {tripToMove.trip.date || 'No Date'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Route: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {tripToMove.trip.route || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Driver: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {tripToMove.trip.driverName || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Distance: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {Math.max(0, (Number(tripToMove.trip.closingKm) || 0) - (Number(tripToMove.trip.startingKm) || 0))} KM
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Particulars: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {tripToMove.trip.particulars || tripToMove.trip.itemName || '-'}
                  </span>
                </div>
              </div>
            </div>

            {/* Target Invoice Selection */}
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Select Destination Invoice:
                </label>

                {/* Quick Filter Search if many bills */}
                {bills.filter((b) => String(b.billNumber) !== String(currentBill.billNumber)).length > 5 && (
                  <div className="relative mb-2">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search by Bill # or Vehicle..."
                      value={targetSearchQuery}
                      onChange={(e) => setTargetSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                )}

                {bills.filter((b) => String(b.billNumber) !== String(currentBill.billNumber)).length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
                    <p className="font-semibold mb-1">No other existing invoices found.</p>
                    <p className="mb-3">There are no other invoices in the system to move this trip into.</p>
                    <button
                      type="button"
                      onClick={() => {
                        const moving = tripToMove;
                        setTripToMove(null);
                        handleInitiateMoveToNew(moving.tripIndex, moving.trip);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <FilePlus className="w-3.5 h-3.5" />
                      <span>Move to a New Invoice instead</span>
                    </button>
                  </div>
                ) : (
                  <select
                    value={targetBillNumber}
                    onChange={(e) => setTargetBillNumber(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    {bills
                      .filter((b) => String(b.billNumber) !== String(currentBill.billNumber))
                      .filter((b) => {
                        if (!targetSearchQuery.trim()) return true;
                        const q = targetSearchQuery.toLowerCase();
                        return (
                          String(b.billNumber).toLowerCase().includes(q) ||
                          (b.vehicleNumber && b.vehicleNumber.toLowerCase().includes(q))
                        );
                      })
                      .map((b) => (
                        <option key={b.billNumber} value={b.billNumber}>
                          Bill #{b.billNumber} | {b.vehicleNumber || 'No Vehicle'} | {b.date} ({b.visibleTrips}/6 Trips)
                        </option>
                      ))}
                  </select>
                )}
              </div>

              {/* Target Bill Placement Settings */}
              {(() => {
                const selectedTarget = bills.find((b) => String(b.billNumber) === String(targetBillNumber));
                if (!selectedTarget) return null;

                const isFull = selectedTarget.visibleTrips >= 6;

                return (
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/50 border border-gray-200 dark:border-zinc-700 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-gray-800 dark:text-zinc-200">
                        Placement in Bill #{selectedTarget.billNumber}:
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isFull ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300' : 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                      }`}>
                        {selectedTarget.visibleTrips} / 6 Trips used
                      </span>
                    </div>

                    {!isFull ? (
                      <div className="space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="radio"
                            name="targetSlotMode"
                            value="append"
                            checked={targetSlotMode === 'append'}
                            onChange={() => setTargetSlotMode('append')}
                            className="mt-0.5 text-blue-600 focus:ring-blue-500"
                          />
                          <div>
                            <div className="text-xs font-semibold text-gray-900 dark:text-white">
                              Add as new Trip {selectedTarget.visibleTrips + 1}
                            </div>
                            <div className="text-[11px] text-gray-500 dark:text-zinc-400">
                              Appends this trip. Bill #{selectedTarget.billNumber} will have {selectedTarget.visibleTrips + 1} trips.
                            </div>
                          </div>
                        </label>

                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="radio"
                            name="targetSlotMode"
                            value="replace"
                            checked={targetSlotMode === 'replace'}
                            onChange={() => setTargetSlotMode('replace')}
                            className="mt-0.5 text-blue-600 focus:ring-blue-500"
                          />
                          <div>
                            <div className="text-xs font-semibold text-gray-900 dark:text-white">
                              Replace an existing trip slot
                            </div>
                            <div className="text-[11px] text-gray-500 dark:text-zinc-400">
                              Overwrites the designated trip slot in destination bill.
                            </div>
                          </div>
                        </label>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-[11px] text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60">
                        Bill #{selectedTarget.billNumber} already has 6 trips (maximum). You must designate which existing trip to replace:
                      </div>
                    )}

                    {(targetSlotMode === 'replace' || isFull) && (
                      <div className="pt-2 border-t border-gray-200 dark:border-zinc-700">
                        <label className="block text-[11px] font-bold text-gray-700 dark:text-zinc-300 mb-1">
                          Designated trip slot to overwrite:
                        </label>
                        <select
                          value={targetReplaceSlot}
                          onChange={(e) => setTargetReplaceSlot(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-medium"
                        >
                          {selectedTarget.trips.slice(0, selectedTarget.visibleTrips).map((t, idx) => (
                            <option key={t.id} value={idx + 1}>
                              Trip {idx + 1} ({t.route ? t.route : 'No Route'} - {t.driverName || 'No Driver'})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Switch view checkbox */}
                    <div className="pt-2 border-t border-gray-200 dark:border-zinc-700">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-700 dark:text-zinc-300">
                        <input
                          type="checkbox"
                          checked={switchAfterMove}
                          onChange={(e) => setSwitchAfterMove(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span>Switch and open destination Invoice #{selectedTarget.billNumber} after moving</span>
                      </label>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Actions */}
            <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setTripToMove(null)}
                disabled={moveSubmitting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  moveSubmitting ||
                  !targetBillNumber ||
                  bills.filter((b) => String(b.billNumber) !== String(currentBill.billNumber)).length === 0
                }
                onClick={handleMoveTripToExistingConfirm}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white active:scale-95 transition-all shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {moveSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Moving Trip...</span>
                  </>
                ) : (
                  <>
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>Confirm & Move Trip</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOVE TRIP TO NEW INVOICE MODAL */}
      {tripToMoveToNew !== null && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 max-w-lg w-full shadow-2xl max-h-[92dvh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <FilePlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white m-0">
                    Create New Invoice from Trip {tripToMoveToNew.tripIndex + 1}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400 m-0">
                    Move this trip into a brand new invoice bill as Trip 1
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTripToMoveToNew(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Trip Preview Card */}
            <div className="mt-4 p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/60 border border-gray-200 dark:border-zinc-700/60 text-xs">
              <div className="font-semibold text-gray-700 dark:text-zinc-300 mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Trip {tripToMoveToNew.tripIndex + 1} Moving to New Bill:</span>
                </span>
                <span className="font-mono text-[11px] text-gray-500">
                  {tripToMoveToNew.trip.date || 'No Date'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Route: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {tripToMoveToNew.trip.route || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Driver: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {tripToMoveToNew.trip.driverName || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Distance: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {Math.max(0, (Number(tripToMoveToNew.trip.closingKm) || 0) - (Number(tripToMoveToNew.trip.startingKm) || 0))} KM
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-zinc-400">Particulars: </span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {tripToMoveToNew.trip.particulars || tripToMoveToNew.trip.itemName || '-'}
                  </span>
                </div>
              </div>
            </div>

            {/* New Invoice Form Fields */}
            <div className="mt-4 space-y-3.5">
              {newBillError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-600 dark:text-red-400 font-medium">
                  {newBillError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    New Bill / Invoice Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newBillNumberInput}
                    onChange={(e) => {
                      setNewBillNumberInput(e.target.value);
                      setNewBillError('');
                    }}
                    placeholder="e.g. 105"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    Invoice Date
                  </label>
                  <input
                    type="text"
                    value={newBillDateInput}
                    onChange={(e) => setNewBillDateInput(e.target.value)}
                    placeholder="DD-MM-YYYY"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                  Vehicle Registration Number
                </label>
                <select
                  value={newBillVehicleInput}
                  onChange={(e) => setNewBillVehicleInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  {availableVehicles.map((v) => (
                    <option key={v.id} value={v.registrationNumber}>
                      {v.registrationNumber} {v.model ? `(${v.model})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                  Consignee Branch Preset
                </label>
                <select
                  value={newBillConsigneePreset}
                  onChange={(e) => setNewBillConsigneePreset(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  {consigneePresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-[11px] text-emerald-800 dark:text-emerald-300">
                Trip {tripToMoveToNew.tripIndex + 1} will become Trip 1 of the new invoice #{newBillNumberInput || '...'}. It will be removed from current Bill #{currentBill.billNumber || '(Current)'}, and the editor will switch to the new bill immediately.
              </div>
            </div>

            {/* Modal Actions */}
            <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setTripToMoveToNew(null)}
                disabled={moveSubmitting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={moveSubmitting || !newBillNumberInput.trim()}
                onClick={handleMoveTripToNewConfirm}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 transition-all shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {moveSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Creating & Moving...</span>
                  </>
                ) : (
                  <>
                    <FilePlus className="w-3.5 h-3.5" />
                    <span>Create Invoice & Move Trip</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOVE FEEDBACK FLOATING TOAST */}
      {moveFeedbackToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 bg-black text-white dark:bg-white dark:text-black rounded-xl shadow-2xl border border-gray-700 dark:border-gray-200 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 dark:text-emerald-600 flex-shrink-0" />
          <span className="text-xs font-semibold">{moveFeedbackToast.message}</span>
          {moveFeedbackToast.billNumber && (
            <button
              type="button"
              onClick={() => {
                const target = bills.find((b) => String(b.billNumber) === moveFeedbackToast.billNumber);
                if (target) openEditor(target);
                setMoveFeedbackToast(null);
              }}
              className="ml-2 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              View Bill #{moveFeedbackToast.billNumber}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMoveFeedbackToast(null)}
            className="p-1 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* DYNAMIC FLOATING TRIP 3-DOTS ACTION MENU (Position Fixed, Z-[9999] - Never clipped by overflow containers or behind anything) */}
      {activeTripMenu !== null && (
        <>
          {/* Transparent Backdrop to dismiss on click outside */}
          <div
            className="fixed inset-0 !m-0 z-[9998] cursor-default bg-transparent"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTripMenu(null);
            }}
          />

          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${activeTripMenu.top}px`,
              left: `${activeTripMenu.left}px`,
              zIndex: 9999,
            }}
            className={`w-56 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl py-1 text-xs text-gray-800 dark:text-zinc-200 animate-in fade-in duration-100 text-left font-normal select-none ${
              activeTripMenu.openUpward ? 'slide-in-from-bottom-2' : 'slide-in-from-top-2'
            }`}
          >
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-zinc-500 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between">
              <span>Trip {activeTripMenu.tripIndex + 1} Actions</span>
              <span className="font-mono text-[9px] text-gray-400">
                {activeTripMenu.trip.route ? activeTripMenu.trip.route.slice(0, 12) + '...' : '#' + (activeTripMenu.tripIndex + 1)}
              </span>
            </div>

            {/* Move to Existing Invoice */}
            <button
              type="button"
              onClick={() => {
                const { tripIndex, trip } = activeTripMenu;
                setActiveTripMenu(null);
                handleInitiateMoveToExisting(tripIndex, trip);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-blue-50 dark:hover:bg-blue-950/40 text-gray-700 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
              <div>
                <div className="font-semibold text-xs">Move to Existing Invoice</div>
                <div className="text-[10px] text-gray-400 dark:text-zinc-500">Transfer to another bill</div>
              </div>
            </button>

            {/* Move to New Invoice */}
            <button
              type="button"
              onClick={() => {
                const { tripIndex, trip } = activeTripMenu;
                setActiveTripMenu(null);
                handleInitiateMoveToNew(tripIndex, trip);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-gray-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <div>
                <div className="font-semibold text-xs">Move to New Invoice</div>
                <div className="text-[10px] text-gray-400 dark:text-zinc-500">Create new bill with this trip</div>
              </div>
            </button>

            <div className="my-1 border-t border-gray-100 dark:border-zinc-800" />

            {/* Delete Trip Option */}
            {activeTripMenu.tripIndex === 0 && currentBill.visibleTrips <= 1 ? (
              <div
                title="Invoice must have at least one trip"
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-300 dark:text-zinc-600 cursor-not-allowed select-none"
              >
                <Trash2 className="w-3.5 h-3.5 flex-shrink-0 opacity-40" />
                <div>
                  <div className="font-semibold text-xs opacity-60">Delete Trip</div>
                  <div className="text-[10px] opacity-60">Single trip required</div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const targetId = activeTripMenu.trip.id;
                  setActiveTripMenu(null);
                  setTripToDelete(targetId);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                <div>
                  <div className="font-semibold text-xs">Delete Trip {activeTripMenu.tripIndex + 1}</div>
                  <div className="text-[10px] text-red-400 dark:text-red-500">Remove from this invoice</div>
                </div>
              </button>
            )}
          </div>
        </>
      )}

      {/* TRIP DELETE WARNING CONFIRMATION MODAL */}
      {tripToDelete !== null && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 max-w-md w-full shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Do you want to delete Trip {tripToDelete}?
            </h3>

            <p className="text-sm text-gray-500 dark:text-zinc-400 mt-2">
              Are you sure you want to delete Trip {tripToDelete}? This action cannot be undone and will remove all entered particulars, route places, and odometer readings for this trip.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTripToDelete(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                No, Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  handleConfirmDeleteTrip(tripToDelete);
                  setTripToDelete(null);
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-700 text-white active:scale-95 transition-all shadow-sm cursor-pointer"
              >
                Yes, Delete Trip {tripToDelete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT TDS PERCENTAGE MODAL */}
      {tdsModalBill !== null && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Percent className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Edit TDS Deduction Rate
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                  Invoice #{tdsModalBill.billNumber} ({tdsModalBill.vehicleNumber})
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                  TDS Deduction Percentage (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={tdsInput}
                    onChange={(e) => setTdsInput(e.target.value)}
                    placeholder="1"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-900 dark:text-zinc-100 font-mono text-sm focus:outline-none focus:border-blue-600"
                    autoFocus
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1.5">
                  Standard transport TDS is 1%. Company automatically cuts this from the gross bill.
                </p>
              </div>

              {/* Financial Calculation Preview */}
              {(() => {
                const gross = calculateBillTotal(tdsModalBill);
                const rate = parseFloat(tdsInput);
                const validRate = isNaN(rate) || rate < 0 ? 0 : rate;
                const tdsCut = Math.round(gross * (validRate / 100));
                const receivable = gross - tdsCut;
                return (
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/60 border border-gray-200 dark:border-zinc-800 space-y-2 text-xs">
                    <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                      <span>Total Invoice Amount:</span>
                      <span className="font-mono font-bold text-gray-900 dark:text-zinc-100">
                        ₹ {gross.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between text-rose-600 dark:text-rose-400">
                      <span>TDS Cut ({validRate}%):</span>
                      <span className="font-mono font-bold">
                        - ₹ {tdsCut.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="border-t border-gray-200 dark:border-zinc-700 pt-2 flex justify-between font-bold text-blue-600 dark:text-blue-400">
                      <span>Total Receivable Amount:</span>
                      <span className="font-mono">
                        ₹ {receivable.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-[11px] text-amber-800 dark:text-amber-300">
                Note: This TDS percentage applies only to the dashboard cards and revenue analytics. It will not modify your printed invoice bill document.
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTdsModalBill(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTds}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white active:scale-95 transition-all shadow-sm cursor-pointer"
              >
                Save TDS Rate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT RECEIVED DATE MODAL */}
      {paymentModalBill && (
        <div
          className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setPaymentModalBill(null)}
        >
          <div
            className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 max-w-md w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white m-0">
                    Mark Payment as Received
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400 m-0">
                    Bill #{paymentModalBill.billNumber} - {paymentModalBill.vehicleNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalBill(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/60 border border-gray-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                <span className="text-gray-600 dark:text-zinc-400 font-medium">Total Receivable Amount:</span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400 text-sm">
                  ₹ {calculateBillReceivable(paymentModalBill).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Payment Received Date
                </label>
                <CustomDatePicker
                  value={paymentDateInput}
                  onChange={(val) => setPaymentDateInput(val)}
                  placeholder="DD-MM-YYYY"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Amount Received
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentAmountMode('same');
                      setPaymentAmountInput(String(calculateBillReceivable(paymentModalBill)));
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      paymentAmountMode === 'same'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-gray-50 dark:bg-zinc-800/70 text-gray-700 dark:text-zinc-300 border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Same Amount (₹ {calculateBillReceivable(paymentModalBill).toLocaleString('en-IN')})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentAmountMode('different')}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      paymentAmountMode === 'different'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-gray-50 dark:bg-zinc-800/70 text-gray-700 dark:text-zinc-300 border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Different Amount
                  </button>
                </div>

                {paymentAmountMode === 'different' && (
                  <div className="mt-2.5">
                    <label className="block text-[11px] font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                      Enter Actual Amount Received (₹) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-500">₹</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        autoFocus
                        value={paymentAmountInput}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => setPaymentAmountInput(e.target.value)}
                        placeholder={String(calculateBillReceivable(paymentModalBill))}
                        className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-2">
                  This bill will be marked as Received, locked automatically, and save this date and received amount.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPaymentModalBill(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPaymentReceived}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 transition-all shadow-sm cursor-pointer"
              >
                Confirm Payment Received
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Apply Global Rate to Upcoming Bills Modal */}
      {confirmUpcomingRateOpen && (
        <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[90] p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl max-w-md w-full shadow-2xl p-6 relative space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Save className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-zinc-100">
                  Apply Rate to This &amp; Upcoming Invoices?
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                  Confirm rate for this invoice and future invoices
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/70 border border-gray-200 dark:border-zinc-700/80 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-500 dark:text-zinc-400">New Trip Rate</span>
                <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 text-sm">
                  ₹ {parseFloat(globalRateInput || '0').toFixed(2)} / KM
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-zinc-400 leading-relaxed pt-1 border-t border-gray-200/70 dark:border-zinc-700/60">
                This rate will be applied to all trips in this invoice and automatically used for all upcoming new invoices. Previously saved invoices will not be changed.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmUpcomingRateOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleSaveDefaultGlobalRate();
                  setConfirmUpcomingRateOpen(false);
                }}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs cursor-pointer"
              >
                Confirm &amp; Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Off-screen A4 Invoice Renderer for Single PDF / Multi-ZIP Export */}
      {bulkExportBill && (
        <div
          ref={bulkExportRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '794px',
            height: '1123px',
            backgroundColor: '#ffffff',
            color: '#000000',
            pointerEvents: 'none',
            zIndex: -1,
            overflow: 'hidden',
          }}
        >
          {renderA4BillSheet(bulkExportBill)}
        </div>
      )}
    </div>
  );
}
