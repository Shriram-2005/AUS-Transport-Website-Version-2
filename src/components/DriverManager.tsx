'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { LoadingSpinner } from './LoadingSpinner';
import {
  Users,
  Plus,
  Search,
  MoreVertical,
  Pencil,
  Trash2,
  Calendar,
  Wallet,
  X,
  Gauge,
  User,
  AlertTriangle,
  RotateCcw,
  GripVertical,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Loader2,
  CheckCircle2,
  Clock,
  Filter,
  Printer,
  Truck,
} from 'lucide-react';
import { CustomDatePicker } from './CustomDatePicker';
import { parseDateToTimestamp } from '@/lib/profitAndLoss';
import {
  fetchPaymentMetaMap,
  savePaymentMetaItem,
  PaymentRecordMeta,
} from '@/lib/paymentMeta';
import {
  Driver,
  getStoredDrivers,
  saveStoredDrivers,
  addStoredDriver,
  updateStoredDriver,
  deleteStoredDriver,
  calculateDriverMonthlyStats,
  calculateDriverTotalStats,
  DRIVERS_CHANGE_EVENT
} from '@/lib/drivers';
import {
  BillData,
  getStoredInvoices,
  INVOICES_CHANGE_EVENT
} from '@/lib/invoices';
import { createClient } from '@/lib/supabase/client';
import { REFRESH_MODULE_EVENT } from '@/lib/headerEvents';
import {
  applyCardOrder,
  saveStoredCardOrder,
  resetStoredCardOrder,
  moveItemInArray,
  getStoredCardOrder,
  CARD_ORDER_CHANGE_EVENT,
} from '@/lib/cardOrder';
import { KpiDashboardBar } from './KpiDashboardBar';
import { StyledSelectDropdown } from './StyledSelectDropdown';
import { KpiCardDefinition } from '@/lib/kpiManager';

export interface DriverAdvance {
  id: string;
  driverId: string;
  driverName: string;
  monthKey: string;
  amount: number;
  notes?: string;
  advanceDate?: string;
  createdAt?: string;
}

const formatMonthLabelFromKey = (monthKey: string): string => {
  const [yrStr, moStr] = monthKey.split('-');
  const yr = parseInt(yrStr, 10);
  const mo = parseInt(moStr, 10);
  if (!yr || !mo) return monthKey;
  const date = new Date(yr, mo - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

const getCurrentMonthKey = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export function DriverManager() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [bills, setBills] = useState<BillData[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // Card reordering state
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [cardOrderVersion, setCardOrderVersion] = useState(0);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [quickRateDriver, setQuickRateDriver] = useState<Driver | null>(null);
  const [deletingDriver, setDeletingDriver] = useState<Driver | null>(null);

  // Driver Advance states
  const [driverAdvances, setDriverAdvances] = useState<DriverAdvance[]>([]);

  // Driver salary payment tracking & filters
  const [salaryPayments, setSalaryPayments] = useState<Record<string, PaymentRecordMeta>>({});
  const [driverStatusFilter, setDriverStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [salaryStatusFilter, setSalaryStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  // Salary Payment Modal state
  const [salaryPayTarget, setSalaryPayTarget] = useState<{
    driver: Driver;
    monthKey: string;
    monthLabel: string;
    netSalary: number;
  } | null>(null);
  const [salaryPayDate, setSalaryPayDate] = useState<string>('');
  const [salaryPayAmountMode, setSalaryPayAmountMode] = useState<'same' | 'different'>('same');
  const [salaryPayAmountInput, setSalaryPayAmountInput] = useState<string>('');
  const [isSavingSalaryPay, setIsSavingSalaryPay] = useState(false);

  // Driver Trip Statement Export (PDF) state
  const [statementDriver, setStatementDriver] = useState<Driver | null>(null);
  const [statementFromDate, setStatementFromDate] = useState<string>('');
  const [statementToDate, setStatementToDate] = useState<string>('');
  const [statementVehicleFilter, setStatementVehicleFilter] = useState<string>('all');
  const [statementIncludeAdvances, setStatementIncludeAdvances] = useState<boolean>(true);
  const [isPrintingStatement, setIsPrintingStatement] = useState<boolean>(false);

  // Per-month row 3-dot menu state
  const [activeMonthMenu, setActiveMonthMenu] = useState<{
    driver: Driver;
    monthKey: string;
    monthLabel: string;
    netSalary: number;
    anchorTop: number;
    anchorRight: number;
  } | null>(null);
  const [quickAdvanceDriver, setQuickAdvanceDriver] = useState<Driver | null>(null);
  const [advanceMonthKey, setAdvanceMonthKey] = useState<string>(getCurrentMonthKey);
  const [advanceAmount, setAdvanceAmount] = useState<string>('');
  const [advanceNotes, setAdvanceNotes] = useState<string>('');
  const [advanceSaving, setAdvanceSaving] = useState<boolean>(false);
  const [advanceError, setAdvanceError] = useState<string | null>(null);

  // Form states
  const [formDriverName, setFormDriverName] = useState('');
  const [formRatePerKm, setFormRatePerKm] = useState<string>('2.50');
  const [quickRateValue, setQuickRateValue] = useState<string>('');

  // Load drivers & invoices on mount and listen to changes
  useEffect(() => {
    setDrivers(getStoredDrivers());
    setBills(getStoredInvoices());

    const handleDriversUpdate = (e: CustomEvent<Driver[]>) => {
      if (e.detail) {
        setDrivers(e.detail);
      } else {
        setDrivers(getStoredDrivers());
      }
    };

    const handleInvoicesUpdate = (e: CustomEvent<BillData[]>) => {
      if (e.detail) {
        setBills(e.detail);
      } else {
        setBills(getStoredInvoices());
      }
    };

    window.addEventListener(DRIVERS_CHANGE_EVENT as any, handleDriversUpdate);
    window.addEventListener(INVOICES_CHANGE_EVENT as any, handleInvoicesUpdate);

    return () => {
      window.removeEventListener(DRIVERS_CHANGE_EVENT as any, handleDriversUpdate);
      window.removeEventListener(INVOICES_CHANGE_EVENT as any, handleInvoicesUpdate);
    };
  }, []);

  const [isLoading, setIsLoading] = useState(true);

  // Fetch latest drivers & invoices directly from Supabase database
  const refreshFromSupabase = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      // Sync drivers from Supabase
      const { data: dData, error: dErr } = await supabase.from('drivers').select('*');
      if (!dErr && dData && dData.length > 0) {
        const loadedDrivers: Driver[] = dData.map((d: any) => ({
          id: d.id,
          name: d.name,
          phone: d.phone || '',
          licenseNumber: d.license_number || '',
          ratePerKm: Number(d.rate_per_km) || 2.5,
          status: (d.status === 'inactive' || d.active === false) ? 'inactive' : 'active',
          joinedDate: d.joined_date || d.created_at || new Date().toISOString(),
        }));
        setDrivers(loadedDrivers);
        saveStoredDrivers(loadedDrivers);
      }

      // Sync invoices from Supabase
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .order('bill_date', { ascending: false });

      if (!error && data && data.length > 0) {
        const loaded: BillData[] = data.map((item: any) => {
          if (item.raw_data && item.raw_data.trips) {
            return {
              ...item.raw_data,
              billNumber: item.bill_number,
              date: item.bill_date,
              vehicleNumber: item.vehicle_number,
            };
          }
          return {
            billNumber: item.bill_number,
            date: item.bill_date,
            vehicleNumber: item.vehicle_number,
            activeTrip: 1,
            visibleTrips: item.trips?.length || 1,
            trips: (item.trips || []).map((t: any, idx: number) => ({
              id: idx + 1,
              enabled: true,
              date: t.date || item.bill_date,
              dcNo: t.dcNo || '',
              particulars: t.particulars || '',
              itemName: t.itemName || 'CHICKS',
              itemQuantity: t.itemQuantity || '',
              driverId: t.driverId || '',
              driverName: t.driverName || '',
              driverRate: Number(t.driverRate) || 0,
              route: t.route || '',
              startingKm: Number(t.startingKm) || 0,
              closingKm: Number(t.closingKm) || 0,
              rate: Number(t.rate) || 20.27,
              tollEnabled: false,
              tollAmount: 0,
            })),
            keralaRtoEnabled: false,
            keralaRtoMultiplier: 0,
            keralaRtoAmount: 0,
            dieselAvgRate: 0,
            rupeesInWordsMode: 'auto',
            rupeesInWordsText: '',
            status: 'unpaid',
          };
        });
        setBills(loaded);
      }

      // Sync driver advances from Supabase
      const { data: advData, error: advErr } = await supabase
        .from('driver_advances')
        .select('*')
        .order('created_at', { ascending: false });

      if (!advErr && advData) {
        setDriverAdvances(
          advData.map((a: any) => ({
            id: a.id,
            driverId: a.driver_id || '',
            driverName: a.driver_name || '',
            monthKey: a.month_key || '',
            amount: Number(a.amount) || 0,
            notes: a.notes || '',
            advanceDate: a.advance_date || '',
            createdAt: a.created_at || '',
          }))
        );
      }

      const salMeta = await fetchPaymentMetaMap(
        '__driver_salary_payments__',
        'aus_driver_salary_payments_meta_v1'
      );
      setSalaryPayments(salMeta);
    } catch (err) {
      console.error('Error refreshing drivers from Supabase:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Sync on mount
  useEffect(() => {
    refreshFromSupabase();
  }, [refreshFromSupabase]);

  // Listen for dedicated module refresh trigger from DashboardHeader
  useEffect(() => {
    const handleModuleRefresh = (e: Event) => {
      const custom = e as CustomEvent<{ module: string }>;
      if (!custom.detail || custom.detail.module === 'drivers' || custom.detail.module === 'overview' || custom.detail.module === 'all') {
        refreshFromSupabase();
      }
    };

    window.addEventListener(REFRESH_MODULE_EVENT as any, handleModuleRefresh);
    return () => {
      window.removeEventListener(REFRESH_MODULE_EVENT as any, handleModuleRefresh);
    };
  }, [refreshFromSupabase]);

  // Close 3-dot menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.driver-action-menu')) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Listen for card order changes from other components or tabs
  useEffect(() => {
    const handleOrderChange = (e: any) => {
      if (!e.detail || e.detail.category === 'drivers') {
        setCardOrderVersion((v) => v + 1);
      }
    };
    window.addEventListener(CARD_ORDER_CHANGE_EVENT as any, handleOrderChange);
    return () => window.removeEventListener(CARD_ORDER_CHANGE_EVENT as any, handleOrderChange);
  }, []);

  // Reorder card handlers
  const handleMoveCard = (driverId: string, direction: 'up' | 'down') => {
    const currentOrdered = applyCardOrder(drivers, (d) => d.id, 'drivers');
    const index = currentOrdered.findIndex((d) => d.id === driverId);
    if (index === -1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentOrdered.length) return;

    const reordered = moveItemInArray(currentOrdered, index, targetIndex);
    const newOrder = reordered.map((d) => d.id);
    saveStoredCardOrder('drivers', newOrder);
    setCardOrderVersion((v) => v + 1);
  };

  const handleReorderCards = (sourceId: string, targetId: string) => {
    const currentOrdered = applyCardOrder(drivers, (d) => d.id, 'drivers');
    const fromIndex = currentOrdered.findIndex((d) => d.id === sourceId);
    const toIndex = currentOrdered.findIndex((d) => d.id === targetId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

    const reordered = moveItemInArray(currentOrdered, fromIndex, toIndex);
    const newOrder = reordered.map((d) => d.id);
    saveStoredCardOrder('drivers', newOrder);
    setCardOrderVersion((v) => v + 1);
  };

  const handleResetCardOrder = () => {
    resetStoredCardOrder('drivers');
    setCardOrderVersion((v) => v + 1);
  };

  const availableDriverMonths = useMemo(() => {
    const map = new Map<string, string>();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const addDateStr = (ds?: string) => {
      const parts = (ds || '').split('-');
      if (parts.length !== 3) return;
      const m = parseInt(parts[1], 10);
      const y = parseInt(parts[2], 10);
      if (Number.isNaN(m) || Number.isNaN(y) || m < 1 || m > 12) return;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (!map.has(key)) map.set(key, `${monthNames[m - 1]} ${y}`);
    };
    bills.forEach((b) => {
      addDateStr(b.date);
      (b.trips || []).forEach((t) => addDateStr(t.date));
    });
    driverAdvances.forEach((a) => {
      if (a.monthKey && !map.has(a.monthKey)) {
        const [y, m] = a.monthKey.split('-');
        const mi = parseInt(m, 10);
        if (!Number.isNaN(mi) && mi >= 1 && mi <= 12) {
          map.set(a.monthKey, `${monthNames[mi - 1]} ${y}`);
        }
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([value, label]) => ({ value, label }));
  }, [bills, driverAdvances]);

  const effectiveBills = useMemo(() => {
    if (monthFilter !== '15days') return bills;
    const now = new Date();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    const fifteenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14, 0, 0, 0, 0).getTime();
    const parseD = (s?: string) => {
      const p = (s || '').split('-');
      if (p.length !== 3) return 0;
      const d = parseInt(p[0], 10);
      const m = parseInt(p[1], 10) - 1;
      const y = parseInt(p[2], 10);
      return new Date(y, m, d).getTime();
    };
    return bills
      .map((b) => {
        const matchingTrips = (b.trips || []).filter((t) => {
          const ts = parseD(t.date || b.date);
          return ts >= fifteenDaysAgo && ts <= todayEnd;
        });
        if (matchingTrips.length > 0) return { ...b, trips: matchingTrips };
        const bTs = parseD(b.date);
        if (bTs >= fifteenDaysAgo && bTs <= todayEnd) return b;
        return null;
      })
      .filter((b): b is BillData => b !== null);
  }, [bills, monthFilter]);

  const openSalaryPaymentModal = useCallback(
    (driver: Driver, monthKey: string, monthLabel: string, netSalary: number) => {
      const key = `${driver.id}::${monthKey}`;
      const existing = salaryPayments[key];
      const now = new Date();
      const todayStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
      setSalaryPayTarget({ driver, monthKey, monthLabel, netSalary });
      setSalaryPayDate(existing?.paymentDate || todayStr);
      const mode = existing?.amountMode === 'different' ? 'different' : 'same';
      setSalaryPayAmountMode(mode);
      setSalaryPayAmountInput(
        mode === 'different' && typeof existing?.receivedAmount === 'number'
          ? String(existing.receivedAmount)
          : String(Math.round(Math.max(0, netSalary)))
      );
    },
    [salaryPayments]
  );

  const handleSaveSalaryPayment = useCallback(async () => {
    if (!salaryPayTarget) return;
    const { driver, monthKey, netSalary } = salaryPayTarget;
    const key = `${driver.id}::${monthKey}`;
    const isDiff = salaryPayAmountMode === 'different';
    const parsed = parseFloat(salaryPayAmountInput);
    const finalAmt = isDiff ? (Number.isFinite(parsed) && parsed >= 0 ? parsed : 0) : Math.max(0, netSalary);
    const meta: PaymentRecordMeta = {
      status: 'paid',
      paymentDate: salaryPayDate.trim(),
      receivedAmount: finalAmt,
      amountMode: isDiff ? 'different' : 'same',
      updatedAt: new Date().toISOString(),
    };
    const nextMap = { ...salaryPayments, [key]: meta };
    setIsSavingSalaryPay(true);
    setSalaryPayments(nextMap);
    try {
      await savePaymentMetaItem(
        '__driver_salary_payments__',
        key,
        meta,
        nextMap,
        'aus_driver_salary_payments_meta_v1'
      );
      setSalaryPayTarget(null);
    } finally {
      setIsSavingSalaryPay(false);
    }
  }, [salaryPayTarget, salaryPayAmountMode, salaryPayAmountInput, salaryPayDate, salaryPayments]);

  const handleMarkSalaryPending = useCallback(
    async (driverId: string, monthKey: string) => {
      const key = `${driverId}::${monthKey}`;
      const nextMap = { ...salaryPayments };
      delete nextMap[key];
      setSalaryPayments(nextMap);
      await savePaymentMetaItem(
        '__driver_salary_payments__',
        key,
        null,
        nextMap,
        'aus_driver_salary_payments_meta_v1'
      );
    },
    [salaryPayments]
  );

  // Driver Trip Statement Export helpers (matching FuelManager PDF statement template)
  const handleOpenDriverStatement = useCallback((driver: Driver) => {
    setStatementDriver(driver);
    setStatementFromDate('');
    setStatementToDate('');
    setStatementVehicleFilter('all');
    setStatementIncludeAdvances(true);
    setActiveMenuId(null);
  }, []);

  const statementTrips = useMemo(() => {
    if (!statementDriver) return [];
    const dId = statementDriver.id;
    const dNameLower = statementDriver.name.trim().toLowerCase();
    const fromTs = statementFromDate ? parseDateToTimestamp(statementFromDate) : 0;
    const toTs = statementToDate ? parseDateToTimestamp(statementToDate) : Number.MAX_SAFE_INTEGER;

    const rows: Array<{
      id: string;
      date: string;
      ts: number;
      billNumber: string | number;
      vehicleNumber: string;
      dcNo: string;
      route: string;
      startingKm: number;
      closingKm: number;
      runningKm: number;
      driverRate: number;
      tripSalary: number;
    }> = [];

    bills.forEach((bill) => {
      if (statementVehicleFilter !== 'all' && bill.vehicleNumber !== statementVehicleFilter) return;
      (bill.trips || []).forEach((t, idx) => {
        if (t.enabled === false) return;
        const tName = (t.driverName || '').trim().toLowerCase();
        const matchesDriver = (t.driverId && t.driverId === dId) || (tName && tName === dNameLower);
        if (!matchesDriver) return;
        const tripDate = t.date || bill.date;
        const ts = parseDateToTimestamp(tripDate);
        if (fromTs && (!ts || ts < fromTs)) return;
        if (toTs && toTs < Number.MAX_SAFE_INTEGER && (!ts || ts > toTs)) return;
        const start = Number(t.startingKm) || 0;
        const close = Number(t.closingKm) || 0;
        const runKm = Math.max(0, close - start);
        const rate = Number(t.driverRate) || Number(statementDriver.ratePerKm) || 0;
        rows.push({
          id: `${bill.billNumber}-${t.id || idx}`,
          date: tripDate,
          ts,
          billNumber: bill.billNumber,
          vehicleNumber: bill.vehicleNumber || '-',
          dcNo: String(t.dcNo || '-'),
          route: t.route || t.particulars || '-',
          startingKm: start,
          closingKm: close,
          runningKm: runKm,
          driverRate: rate,
          tripSalary: runKm * rate,
        });
      });
    });

    return rows.sort((a, b) => a.ts - b.ts);
  }, [statementDriver, bills, statementFromDate, statementToDate, statementVehicleFilter]);

  const statementVehicleOptions = useMemo(() => {
    if (!statementDriver) return [];
    const dId = statementDriver.id;
    const dNameLower = statementDriver.name.trim().toLowerCase();
    const set = new Set<string>();
    bills.forEach((b) => {
      const hasDriver = (b.trips || []).some(
        (t) =>
          t.enabled !== false &&
          ((t.driverId && t.driverId === dId) || (t.driverName || '').trim().toLowerCase() === dNameLower)
      );
      if (hasDriver && b.vehicleNumber) set.add(b.vehicleNumber);
    });
    return Array.from(set).sort();
  }, [statementDriver, bills]);

  const statementSummary = useMemo(() => {
    const totalKm = statementTrips.reduce((s, r) => s + r.runningKm, 0);
    const totalSalary = statementTrips.reduce((s, r) => s + r.tripSalary, 0);

    let totalAdvance = 0;
    if (statementDriver && statementIncludeAdvances) {
      const dId = statementDriver.id;
      const dNameLower = statementDriver.name.trim().toLowerCase();
      const fromTs = statementFromDate ? parseDateToTimestamp(statementFromDate) : 0;
      const toTs = statementToDate ? parseDateToTimestamp(statementToDate) : Number.MAX_SAFE_INTEGER;
      driverAdvances.forEach((a) => {
        const matches = (a.driverId && a.driverId === dId) || a.driverName.trim().toLowerCase() === dNameLower;
        if (!matches) return;
        if (fromTs || (toTs && toTs < Number.MAX_SAFE_INTEGER)) {
          const advDate = a.advanceDate || (a.monthKey ? `01-${a.monthKey.split('-')[1]}-${a.monthKey.split('-')[0]}` : '');
          const ts = parseDateToTimestamp(advDate);
          if (fromTs && ts && ts < fromTs) return;
          if (toTs < Number.MAX_SAFE_INTEGER && ts && ts > toTs) return;
        }
        totalAdvance += Number(a.amount) || 0;
      });
    }

    return {
      tripCount: statementTrips.length,
      totalKm,
      totalSalary,
      totalAdvance,
      netPayable: totalSalary - totalAdvance,
    };
  }, [statementTrips, statementDriver, statementIncludeAdvances, driverAdvances, statementFromDate, statementToDate]);

  const handlePrintDriverStatement = useCallback(() => {
    if (!statementDriver) return;
    setIsPrintingStatement(true);
    const printEl = document.getElementById('aus_driver_statement_print_root');
    if (!printEl) {
      setIsPrintingStatement(false);
      return;
    }

    let printFrame = document.getElementById('aus_driver_print_frame') as HTMLIFrameElement | null;
    if (printFrame) printFrame.remove();

    printFrame = document.createElement('iframe');
    printFrame.id = 'aus_driver_print_frame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = 'none';
    printFrame.style.visibility = 'hidden';
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow?.document;
    if (!frameDoc) {
      setIsPrintingStatement(false);
      window.print();
      return;
    }

    frameDoc.open();
    frameDoc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Driver Trip Statement - ${statementDriver.name}</title>
    <style>
      @page { size: A4 portrait; margin: 12mm 10mm; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #111827; background: #fff; line-height: 1.4; font-size: 11px; }
      .statement-container { width: 100%; }
      .header-title { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
      .company-name { font-size: 18px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; }
      .report-title { font-size: 13px; font-weight: 700; color: #374151; margin-top: 2px; }
      .meta-grid { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; background: #f9fafb; border: 1px solid #e5e7eb; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; font-size: 11px; }
      .meta-item { display: flex; flex-direction: column; }
      .meta-label { font-size: 9px; text-transform: uppercase; color: #6b7280; font-weight: 700; letter-spacing: 0.5px; }
      .meta-value { font-size: 12px; font-weight: 700; color: #111827; font-family: monospace; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
      th { background: #f3f4f6; border: 1px solid #000; padding: 6px 8px; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; text-align: left; }
      td { border: 1px solid #d1d5db; padding: 5px 8px; font-size: 10px; }
      .text-center { text-align: center; }
      .text-right { text-align: right; }
      .font-mono { font-family: monospace; }
      .font-bold { font-weight: 700; }
      .totals-row td { border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: 800; background: #f9fafb; font-size: 11px; }
      .summary-box { margin-top: 10px; padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 11px; line-height: 1.6; }
      .signature-row { display: flex; justify-content: space-between; margin-top: 45px; padding-top: 8px; }
      .signature-line { border-top: 1px dashed #4b5563; width: 180px; text-align: center; font-size: 10px; font-weight: 600; color: #4b5563; padding-top: 4px; }
    </style>
  </head>
  <body>${printEl.innerHTML}</body>
</html>`);
    frameDoc.close();

    setTimeout(() => {
      printFrame?.contentWindow?.focus();
      printFrame?.contentWindow?.print();
      setIsPrintingStatement(false);
    }, 250);
  }, [statementDriver]);

  // Pure Database KPI Cards for Drivers
  const driverCards = useMemo<KpiCardDefinition[]>(() => {
    let totalKm = 0;
    let totalSalary = 0;
    let totalTrips = 0;
    let totalRateSum = 0;
    let thisMonthSalary = 0;
    let thisMonthTrips = 0;
    let paidSalaryTotal = 0;
    let paidMonthsCount = 0;
    let pendingSalaryTotal = 0;
    let pendingMonthsCount = 0;
    let totalAdvancesPaid = 0;

    let topDriverName = '';
    let topDriverPay = 0;
    let topKmDriverName = '';
    let topKmDriverKm = 0;

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const specificMonth = monthFilter !== 'all' && monthFilter !== '15days' ? monthFilter : null;

    drivers.forEach((d) => {
      if (driverStatusFilter === 'active' && d.status === 'inactive') return;
      if (driverStatusFilter === 'inactive' && d.status !== 'inactive') return;
      totalRateSum += Number(d.ratePerKm || 0);
      const monthlyStats = calculateDriverMonthlyStats(d, effectiveBills).filter((m) =>
        specificMonth ? m.monthKey === specificMonth : true
      );
      const s = specificMonth
        ? monthlyStats.reduce(
            (acc, m) => ({
              totalKm: acc.totalKm + m.totalKm,
              totalSalary: acc.totalSalary + m.totalSalary,
              tripCount: acc.tripCount + m.tripCount,
            }),
            { totalKm: 0, totalSalary: 0, tripCount: 0 }
          )
        : calculateDriverTotalStats(d, effectiveBills);

      totalKm += s.totalKm;
      totalSalary += s.totalSalary;
      totalTrips += s.tripCount;

      const driverNameLower = d.name.trim().toLowerCase();
      const drvAdvs = driverAdvances.filter(
        (a) =>
          ((a.driverId && a.driverId === d.id) || a.driverName.trim().toLowerCase() === driverNameLower) &&
          (specificMonth ? a.monthKey === specificMonth : true)
      );
      const drvAdvSum = drvAdvs.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
      totalAdvancesPaid += drvAdvSum;

      // Collect all months (trip months + advance months) to compute Paid vs Pending net salary
      const monthKeys = new Set<string>([
        ...monthlyStats.map((m) => m.monthKey),
        ...drvAdvs.map((a) => a.monthKey).filter(Boolean),
      ]);

      monthKeys.forEach((mk) => {
        const mStat = monthlyStats.find((m) => m.monthKey === mk);
        const gross = Math.round(mStat?.totalSalary || 0);
        const mAdv = drvAdvs
          .filter((a) => a.monthKey === mk)
          .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
        const net = Math.max(0, gross - Math.round(mAdv));
        const pay = salaryPayments[`${d.id}::${mk}`];
        if (pay?.status === 'paid') {
          paidSalaryTotal += typeof pay.receivedAmount === 'number' ? pay.receivedAmount : net;
          paidMonthsCount += 1;
        } else if (net > 0) {
          pendingSalaryTotal += net;
          pendingMonthsCount += 1;
        }
      });

      if (s.totalSalary > topDriverPay) {
        topDriverPay = s.totalSalary;
        topDriverName = d.name;
      }
      if (s.totalKm > topKmDriverKm) {
        topKmDriverKm = s.totalKm;
        topKmDriverName = d.name;
      }

      const curStat = monthlyStats.find((m) => m.monthKey === currentMonthKey);
      if (curStat) {
        thisMonthSalary += curStat.totalSalary;
        thisMonthTrips += curStat.tripCount;
      }
    });

    const avgRate = drivers.length > 0 ? totalRateSum / drivers.length : 0;
    const activeCount = drivers.filter((d) => d.status !== 'inactive').length;

    return [
      {
        key: 'total_salary',
        title: 'Total Driver Pay',
        value: `₹ ${Math.round(totalSalary).toLocaleString('en-IN')}`,
        subtitle: `Across ${totalTrips.toLocaleString('en-IN')} trips`,
        icon: 'wallet',
        color: 'indigo',
        description: 'Combined driver trip earnings from invoices',
      },
      {
        key: 'paid_salary',
        title: 'Salary Paid',
        value: `₹ ${Math.round(paidSalaryTotal).toLocaleString('en-IN')}`,
        subtitle: `${paidMonthsCount} ${paidMonthsCount === 1 ? 'month' : 'months'} settled`,
        icon: 'check',
        color: 'emerald',
        description: 'Driver monthly net salaries marked as paid',
      },
      {
        key: 'pending_salary',
        title: 'Pending Salary',
        value: `₹ ${Math.round(pendingSalaryTotal).toLocaleString('en-IN')}`,
        subtitle: `${pendingMonthsCount} ${pendingMonthsCount === 1 ? 'month' : 'months'} unpaid`,
        icon: 'clock',
        color: 'rose',
        description: 'Remaining net salaries to be settled',
      },
      {
        key: 'total_advances',
        title: 'Advances Paid',
        value: `₹ ${Math.round(totalAdvancesPaid).toLocaleString('en-IN')}`,
        subtitle: 'Deducted from gross trip pay',
        icon: 'wallet',
        color: 'amber',
        description: 'Total driver salary advances recorded',
      },
      {
        key: 'total_drivers',
        title: 'Total Drivers',
        value: `${drivers.length} ${drivers.length === 1 ? 'Driver' : 'Drivers'}`,
        subtitle: `${activeCount} active on duty`,
        icon: 'users',
        color: 'emerald',
        description: 'Total registered drivers and active count',
      },
      {
        key: 'total_km',
        title: 'Distance Driven',
        value: `${totalKm.toLocaleString('en-IN')} KM`,
        subtitle: `Across ${totalTrips.toLocaleString('en-IN')} driver trips`,
        icon: 'gauge',
        color: 'blue',
        description: 'Total kilometers logged under driver names',
      },
      {
        key: 'avg_rate',
        title: 'Avg Driver Rate',
        value: `₹ ${avgRate.toFixed(2)} / KM`,
        subtitle: 'Fleet compensation rate',
        icon: 'percent',
        color: 'amber',
        description: 'Fleet-wide average salary rate per kilometer',
      },
      {
        key: 'this_month_salary',
        title: 'This Month Pay',
        value: `₹ ${Math.round(thisMonthSalary).toLocaleString('en-IN')}`,
        subtitle: `${thisMonthTrips} trips in current month`,
        icon: 'trending',
        color: 'cyan',
        description: 'Driver salaries earned in current calendar month',
      },
      {
        key: 'total_trips',
        title: 'Driver Trips',
        value: `${totalTrips.toLocaleString('en-IN')} ${totalTrips === 1 ? 'Trip' : 'Trips'}`,
        subtitle: 'Assigned freight trips logged',
        icon: 'calendar',
        color: 'purple',
        description: 'Total trips where a driver was assigned',
      },
      {
        key: 'top_driver_pay',
        title: 'Top Earning Driver',
        value: topDriverName || 'None',
        subtitle: topDriverPay > 0 ? `₹ ${Math.round(topDriverPay).toLocaleString('en-IN')} earned` : 'No earnings yet',
        icon: 'award',
        color: 'rose',
        description: 'Driver with highest cumulative earnings',
      },
      {
        key: 'top_driver_km',
        title: 'Top Distance Driver',
        value: topKmDriverName || 'None',
        subtitle: topKmDriverKm > 0 ? `${topKmDriverKm.toLocaleString('en-IN')} KM driven` : 'No KM logged',
        icon: 'award',
        color: 'slate',
        description: 'Driver with highest distance logged',
      },
    ];
  }, [drivers, effectiveBills, driverAdvances, salaryPayments, driverStatusFilter, monthFilter]);

  const defaultDriverKeys = ['total_salary', 'paid_salary', 'pending_salary', 'total_advances'];

  // Filtered drivers by search query, status filters, and user-defined card order
  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const specificMonth = monthFilter !== 'all' && monthFilter !== '15days' ? monthFilter : null;

    const list = drivers.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q)) return false;
      if (driverStatusFilter === 'active' && d.status === 'inactive') return false;
      if (driverStatusFilter === 'inactive' && d.status !== 'inactive') return false;

      if (salaryStatusFilter !== 'all') {
        const mStats = calculateDriverMonthlyStats(d, effectiveBills).filter((m) =>
          specificMonth ? m.monthKey === specificMonth : true
        );
        const hasPaid = mStats.some((m) => salaryPayments[`${d.id}::${m.monthKey}`]?.status === 'paid');
        const hasPending = mStats.some((m) => {
          const pay = salaryPayments[`${d.id}::${m.monthKey}`];
          return pay?.status !== 'paid' && m.totalSalary > 0;
        });
        if (salaryStatusFilter === 'paid' && !hasPaid) return false;
        if (salaryStatusFilter === 'pending' && !hasPending) return false;
      }

      return true;
    });

    return applyCardOrder(list, (d) => d.id, 'drivers');
  }, [drivers, searchQuery, driverStatusFilter, salaryStatusFilter, monthFilter, effectiveBills, salaryPayments, cardOrderVersion]);

  // Open Add Driver Modal
  const handleOpenAddModal = () => {
    setFormDriverName('');
    setFormRatePerKm('2.50');
    setIsAddModalOpen(true);
    setActiveMenuId(null);
  };

  // Submit Add Driver
  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formDriverName.trim();
    if (!cleanName) return;
    const rate = parseFloat(formRatePerKm) || 2.50;

    const newDriver = addStoredDriver({
      name: cleanName,
      ratePerKm: rate,
      status: 'active',
    });
    setDrivers((prev) => [newDriver, ...prev.filter((d) => d.name !== cleanName)]);

    setIsAddModalOpen(false);
    setFormDriverName('');
    setFormRatePerKm('2.50');

    try {
      const supabase = createClient();
      await supabase.from('drivers').upsert(
        { name: cleanName, rate_per_km: rate, status: 'active', updated_at: new Date().toISOString() },
        { onConflict: 'name' }
      );
    } catch (err) {
      console.error('Error saving driver to Supabase:', err);
    }
  };

  // Open Edit Modal
  const handleOpenEditModal = (driver: Driver) => {
    setEditingDriver(driver);
    setFormDriverName(driver.name);
    setFormRatePerKm(String(driver.ratePerKm || 2.50));
    setActiveMenuId(null);
  };

  // Submit Edit Driver
  const handleEditDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDriver) return;
    const cleanName = formDriverName.trim();
    if (!cleanName) return;
    const rate = parseFloat(formRatePerKm) || 2.50;
    const oldName = editingDriver.name;

    updateStoredDriver(editingDriver.id, {
      name: cleanName,
      ratePerKm: rate,
    });
    setDrivers((prev) =>
      prev.map((d) => (d.id === editingDriver.id ? { ...d, name: cleanName, ratePerKm: rate } : d))
    );

    setEditingDriver(null);
    setFormDriverName('');
    setFormRatePerKm('2.50');

    try {
      const supabase = createClient();
      await supabase.from('drivers').upsert(
        { name: cleanName, rate_per_km: rate, status: 'active', updated_at: new Date().toISOString() },
        { onConflict: 'name' }
      );
    } catch (err) {
      console.error('Error updating driver in Supabase:', err);
    }
  };

  // Open Quick Rate Update Modal
  const handleOpenQuickRate = (driver: Driver) => {
    setQuickRateDriver(driver);
    setQuickRateValue(String(driver.ratePerKm || 2.50));
    setActiveMenuId(null);
  };

  // Helper: get advances for a driver & monthKey
  const getDriverMonthAdvances = useCallback(
    (driver: Driver, monthKey: string): DriverAdvance[] => {
      const nameLower = driver.name.trim().toLowerCase();
      return driverAdvances.filter(
        (a) =>
          a.monthKey === monthKey &&
          ((a.driverId && a.driverId === driver.id) ||
            a.driverName.trim().toLowerCase() === nameLower)
      );
    },
    [driverAdvances]
  );

  // Open Quick Advance Modal
  const handleOpenQuickAdvance = (driver: Driver) => {
    const monthlyStats = calculateDriverMonthlyStats(driver, bills);
    const defaultMonth =
      monthlyStats.length > 0 ? monthlyStats[0].monthKey : getCurrentMonthKey();
    setQuickAdvanceDriver(driver);
    setAdvanceMonthKey(defaultMonth);
    setAdvanceAmount('');
    setAdvanceNotes('');
    setAdvanceError(null);
    setActiveMenuId(null);
  };

  // Submit New Driver Advance
  const handleQuickAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAdvanceDriver || !advanceMonthKey) return;

    const amt = parseFloat(advanceAmount);
    if (isNaN(amt) || amt <= 0) {
      setAdvanceError('Please enter a valid advance amount greater than 0.');
      return;
    }

    setAdvanceSaving(true);
    setAdvanceError(null);
    try {
      const supabase = createClient();
      const todayStr = new Date().toISOString().split('T')[0];
      const { data, error } = await supabase
        .from('driver_advances')
        .insert([
          {
            driver_id: quickAdvanceDriver.id,
            driver_name: quickAdvanceDriver.name,
            month_key: advanceMonthKey,
            amount: amt,
            notes: advanceNotes.trim(),
            advance_date: todayStr,
          },
        ])
        .select('*')
        .single();

      if (error) {
        setAdvanceError(
          error.message.includes('driver_advances')
            ? 'Table driver_advances not found in Supabase. Please run Section 20 of schema.sql.'
            : error.message
        );
        return;
      }

      if (data) {
        const created: DriverAdvance = {
          id: data.id,
          driverId: data.driver_id || quickAdvanceDriver.id,
          driverName: data.driver_name || quickAdvanceDriver.name,
          monthKey: data.month_key || advanceMonthKey,
          amount: Number(data.amount) || amt,
          notes: data.notes || '',
          advanceDate: data.advance_date || todayStr,
          createdAt: data.created_at || new Date().toISOString(),
        };
        setDriverAdvances((prev) => [created, ...prev]);
        setAdvanceAmount('');
        setAdvanceNotes('');
      }
    } catch (err: any) {
      setAdvanceError(err?.message || 'Failed to save advance amount.');
    } finally {
      setAdvanceSaving(false);
    }
  };

  // Delete an Advance entry
  const handleDeleteAdvance = async (advanceId: string) => {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('driver_advances')
        .delete()
        .eq('id', advanceId);

      if (!error) {
        setDriverAdvances((prev) => prev.filter((a) => a.id !== advanceId));
      } else {
        setAdvanceError(error.message);
      }
    } catch (err: any) {
      setAdvanceError(err?.message || 'Failed to delete advance entry.');
    }
  };

  // Submit Quick Rate Update
  const handleQuickRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRateDriver) return;

    const rateNum = parseFloat(quickRateValue) || 0;
    const driverName = quickRateDriver.name;
    updateStoredDriver(quickRateDriver.id, {
      ratePerKm: rateNum,
    });
    setDrivers((prev) =>
      prev.map((d) => (d.id === quickRateDriver.id ? { ...d, ratePerKm: rateNum } : d))
    );

    setQuickRateDriver(null);
    setQuickRateValue('');

    try {
      const supabase = createClient();
      await supabase
        .from('drivers')
        .update({ rate_per_km: rateNum, updated_at: new Date().toISOString() })
        .eq('name', driverName);
    } catch (err) {
      console.error('Error updating driver rate in Supabase:', err);
    }
  };

  // Confirm Delete Driver
  const handleConfirmDelete = async () => {
    if (deletingDriver) {
      const target = deletingDriver;
      deleteStoredDriver(target.id);
      setDrivers((prev) => prev.filter((d) => d.id !== target.id));
      setDeletingDriver(null);

      try {
        const supabase = createClient();
        await supabase.from('drivers').delete().eq('name', target.name);
      } catch (err) {
        console.error('Error deleting driver from Supabase:', err);
      }
    }
  };

  if (isLoading) {
    return <LoadingSpinner label="Loading drivers..." fullScreen />;
  }

  return (
    <div className="space-y-6">
      {/* Top Header: Matching Vehicle, Fuel, Maintenance, and Expense Managers */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-gray-200 dark:border-zinc-800">
        <div>
          <h2 className="text-[clamp(1.15rem,2.2vw,1.5rem)] font-extrabold text-gray-900 dark:text-zinc-100 tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            <span>Drivers Management</span>
          </h2>
          <p className="text-sm text-gray-500 dark:text-zinc-400 mt-1">
            Manage drivers, kilometer rates, and live trip salary calculations from invoices
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Reorder Cards Toggle Button */}
          <button
            type="button"
            onClick={() => setIsReorderMode((prev) => !prev)}
            title="Toggle driver card reordering"
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              isReorderMode
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700 shadow-xs'
                : 'bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{isReorderMode ? 'Done Reordering' : 'Reorder Cards'}</span>
          </button>

          {/* Reset Order Button */}
          {getStoredCardOrder('drivers').length > 0 && (
            <button
              type="button"
              onClick={handleResetCardOrder}
              title="Reset to default registration order"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:text-red-600 hover:bg-red-50 dark:text-zinc-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 border border-transparent transition-all cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}

          {/* Search Box */}
          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search driver name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-gray-50/50 dark:bg-zinc-800/50 text-gray-900 dark:text-zinc-100 text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Add Driver Button */}
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Driver</span>
          </button>
        </div>
      </div>

      {/* Driver Filters Bar */}
      <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl p-3 sm:p-3.5 shadow-xs flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-zinc-500 mr-1">
          <Filter className="w-3.5 h-3.5" />
          <span>Filters</span>
        </div>

        <StyledSelectDropdown
          title="Filter Driver Status"
          value={driverStatusFilter}
          defaultValue="all"
          onChange={(val) => setDriverStatusFilter(val as 'all' | 'active' | 'inactive')}
          icon={<Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
          options={[
            { value: 'all', label: 'All Drivers' },
            { value: 'active', label: 'Active Only' },
            { value: 'inactive', label: 'Inactive Only' },
          ]}
        />

        <StyledSelectDropdown
          title="Filter Salary Payment"
          value={salaryStatusFilter}
          defaultValue="all"
          onChange={(val) => setSalaryStatusFilter(val as 'all' | 'paid' | 'pending')}
          icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
          options={[
            { value: 'all', label: 'All Salary Status' },
            { value: 'paid', label: 'Salary Paid' },
            { value: 'pending', label: 'Salary Pending' },
          ]}
        />

        <StyledSelectDropdown
          title="Filter Period / Month"
          value={monthFilter}
          defaultValue="all"
          onChange={(val) => setMonthFilter(val)}
          icon={<Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
          options={[
            { value: 'all', label: 'All Months' },
            { value: '15days', label: 'Last 15 Days' },
            ...availableDriverMonths,
          ]}
        />

        {(driverStatusFilter !== 'all' ||
          salaryStatusFilter !== 'all' ||
          monthFilter !== 'all' ||
          searchQuery.trim() !== '') && (
          <button
            type="button"
            onClick={() => {
              setDriverStatusFilter('all');
              setSalaryStatusFilter('all');
              setMonthFilter('all');
              setSearchQuery('');
            }}
            className="h-9 inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-900/60 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Pure Database-Backed Dynamic KPI Dashboard Bar */}
      <KpiDashboardBar
        category="drivers"
        availableCards={driverCards}
        defaultKeys={defaultDriverKeys}
      />

      {/* Reordering Instructions Banner */}
      {isReorderMode && (
        <div className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-300 text-xs flex items-center justify-between animate-in fade-in duration-100">
          <div className="flex items-center gap-2">
            <GripVertical className="w-4 h-4" />
            <span>Reorder Mode: Drag cards or use the arrow buttons to arrange drivers in your preferred order.</span>
          </div>
          <button
            type="button"
            onClick={() => setIsReorderMode(false)}
            className="font-bold underline hover:no-underline cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Drivers Grid */}
      {filteredDrivers.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl p-12 text-center">
          <Users className="w-12 h-12 text-gray-300 dark:text-zinc-700 mx-auto mb-3" />
          <h3 className="text-base font-bold text-gray-900 dark:text-zinc-100 mb-1">
            No Drivers Found
          </h3>
          <p className="text-sm text-gray-500 dark:text-zinc-400 mb-4">
            {searchQuery ? `No drivers matched "${searchQuery}"` : 'Get started by adding your first driver.'}
          </p>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Driver</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDrivers.map((driver, index) => {
            const monthlyStats = calculateDriverMonthlyStats(driver, bills);
            const totalStats = calculateDriverTotalStats(driver, bills);

            return (
              <div
                key={driver.id}
                draggable={isReorderMode}
                onDragStart={(e) => {
                  if (!isReorderMode) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.setData('text/plain', driver.id);
                  setDraggedCardId(driver.id);
                }}
                onDragOver={(e) => {
                  if (!isReorderMode) return;
                  e.preventDefault();
                  if (draggedCardId && draggedCardId !== driver.id) {
                    setDragOverCardId(driver.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverCardId === driver.id) {
                    setDragOverCardId(null);
                  }
                }}
                onDrop={(e) => {
                  if (!isReorderMode) return;
                  e.preventDefault();
                  const sourceId = e.dataTransfer.getData('text/plain') || draggedCardId;
                  const targetId = driver.id;
                  if (sourceId && targetId && sourceId !== targetId) {
                    handleReorderCards(sourceId, targetId);
                  }
                  setDraggedCardId(null);
                  setDragOverCardId(null);
                }}
                className={`bg-white dark:bg-zinc-900 border rounded-2xl p-3.5 sm:p-5 shadow-xs transition-all flex flex-col justify-between relative group min-w-0 ${
                  draggedCardId === driver.id
                    ? 'opacity-40 border-blue-400 scale-[0.99]'
                    : dragOverCardId === driver.id
                    ? 'border-blue-500 ring-2 ring-blue-500/40 scale-[1.01]'
                    : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 dark:hover:border-zinc-700'
                }`}
              >
                {/* Top Section: Driver Name, Rate, and 3-Dot Menu */}
                <div className="flex items-center justify-between gap-2 pr-9 sm:pr-0">
                  {/* 1. Driver Name */}
                  <div className="space-y-0.5 sm:space-y-1 min-w-0 flex-1">
                    <span className="text-[clamp(0.6rem,0.9vw,0.75rem)] uppercase font-bold tracking-wider text-gray-400 dark:text-zinc-500 block">
                      Driver Name
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex items-center gap-1 shrink-0" title={isReorderMode ? 'Drag to reorder card' : undefined}>
                        {isReorderMode && (
                          <GripVertical className="w-4 h-4 text-blue-500 cursor-grab active:cursor-grabbing shrink-0" />
                        )}
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                          <User className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[clamp(0.9rem,1.6vw,1.2rem)] font-extrabold font-mono text-gray-900 dark:text-zinc-100 tracking-tight truncate">
                          {driver.name}
                        </h3>
                        <p className="text-[clamp(0.65rem,0.95vw,0.75rem)] font-mono font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                          Rate: ₹{Number(driver.ratePerKm || 0).toFixed(2)} / KM
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 2. Total KMs & Salary Summary */}
                  <div className="text-right sm:pr-2 space-y-0.5 sm:space-y-1 shrink-0">
                    <span className="text-[clamp(0.6rem,0.9vw,0.75rem)] uppercase font-bold tracking-wider text-gray-400 dark:text-zinc-500 block">
                      Total Salary
                    </span>
                    <div className="flex items-baseline justify-end gap-1 font-mono">
                      <span className="text-[clamp(0.95rem,1.9vw,1.45rem)] font-black text-gray-900 dark:text-zinc-100 tracking-tight">
                        ₹{Math.round(totalStats.totalSalary).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[clamp(0.6rem,0.9vw,0.75rem)] font-mono font-medium text-gray-500 dark:text-zinc-400">
                      {totalStats.totalKm.toLocaleString('en-IN')} KM ({totalStats.tripCount} {totalStats.tripCount === 1 ? 'trip' : 'trips'})
                    </p>
                  </div>

                  {/* 3. Action Menu & Quick Reorder Controls */}
                  <div className="absolute top-3 right-3 sm:static flex items-center gap-1.5 shrink-0">
                    {isReorderMode && (
                      <div className="flex items-center gap-0.5 bg-gray-100 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveCard(driver.id, 'up');
                          }}
                          title="Move earlier (left / up)"
                          className="p-1 rounded-lg text-gray-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-zinc-400 px-1">
                          {index + 1}
                        </span>
                        <button
                          type="button"
                          disabled={index === filteredDrivers.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveCard(driver.id, 'down');
                          }}
                          title="Move later (right / down)"
                          className="p-1 rounded-lg text-gray-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="relative driver-action-menu shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuId(activeMenuId === driver.id ? null : driver.id);
                        }}
                        title="Driver Operations"
                        className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/80 hover:bg-gray-100 dark:hover:bg-zinc-700/80 text-gray-700 dark:text-zinc-300 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                      >
                        <MoreVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </button>

                      {/* Dropdown Menu */}
                      {activeMenuId === driver.id && (
                        <div className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl shadow-xl z-30 p-1.5 space-y-0.5 animate-in fade-in-50 zoom-in-95 duration-100">
                          {/* Edit Driver Option */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(driver)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-zinc-200 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-colors cursor-pointer text-left"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Driver & Rate</span>
                          </button>

                          {/* Quick Update Rate Option */}
                          <button
                            type="button"
                            onClick={() => handleOpenQuickRate(driver)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-zinc-200 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-colors cursor-pointer text-left"
                          >
                            <Gauge className="w-3.5 h-3.5" />
                            <span>Quick Change Rate</span>
                          </button>

                          {/* Advance Paid Option */}
                          <button
                            type="button"
                            onClick={() => handleOpenQuickAdvance(driver)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-zinc-200 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-600 dark:hover:text-amber-400 rounded-lg transition-colors cursor-pointer text-left"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>Advance Paid (₹)</span>
                          </button>

                          {/* Mark Salary Paid / Unpaid Option */}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuId(null);
                              const latestStat = monthlyStats[0];
                              const mk = latestStat?.monthKey || getCurrentMonthKey();
                              const ml = latestStat?.monthLabel || formatMonthLabelFromKey(mk);
                              const adv = getDriverMonthAdvances(driver, mk).reduce((s, a) => s + (Number(a.amount) || 0), 0);
                              const net = Math.round(latestStat?.totalSalary || 0) - Math.round(adv);
                              openSalaryPaymentModal(driver, mk, ml, net);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg transition-colors cursor-pointer text-left"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Salary Paid / Unpaid</span>
                          </button>

                          {/* Export Driver Trips Statement (PDF) */}
                          <button
                            type="button"
                            onClick={() => handleOpenDriverStatement(driver)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors cursor-pointer text-left"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Export Trips Statement (PDF)</span>
                          </button>

                          {/* Reorder Card Position */}
                          <div className="pt-1 mt-1 border-t border-gray-100 dark:border-zinc-800">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveCard(driver.id, 'up');
                                setActiveMenuId(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer text-left disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                              <span>Move Earlier (Left / Up)</span>
                            </button>
                            <button
                              type="button"
                              disabled={index === filteredDrivers.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveCard(driver.id, 'down');
                                setActiveMenuId(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer text-left disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                              <span>Move Later (Right / Down)</span>
                            </button>
                          </div>

                          <div className="border-t border-gray-100 dark:border-zinc-800 my-1" />

                          {/* Delete Option */}
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingDriver(driver);
                              setActiveMenuId(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer text-left"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Driver</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Monthly Running KM & Salary Table */}
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-700 dark:text-zinc-300">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Monthly Trip Salary Breakdown</span>
                    </div>
                    {totalStats.totalKm > 0 && (
                      <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400">
                        {totalStats.totalKm.toLocaleString('en-IN')} KM driven
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-gray-200/80 dark:border-zinc-800 bg-gray-50/60 dark:bg-zinc-800/30">
                    {(() => {
                      // Merge trip months and any advance-only months
                      const driverNameLower = driver.name.trim().toLowerCase();
                      const advanceOnlyMonthKeys = Array.from(
                        new Set(
                          driverAdvances
                            .filter(
                              (a) =>
                                (a.driverId && a.driverId === driver.id) ||
                                a.driverName.trim().toLowerCase() === driverNameLower
                            )
                            .map((a) => a.monthKey)
                            .filter((mk) => mk && !monthlyStats.some((s) => s.monthKey === mk))
                        )
                      );
                      const specificMonth = monthFilter !== 'all' && monthFilter !== '15days' ? monthFilter : null;
                      const mergedStats = [
                        ...monthlyStats,
                        ...advanceOnlyMonthKeys.map((mk) => ({
                          monthKey: mk,
                          monthLabel: formatMonthLabelFromKey(mk),
                          totalKm: 0,
                          totalSalary: 0,
                          tripCount: 0,
                        })),
                      ]
                        .filter((s) => (specificMonth ? s.monthKey === specificMonth : true))
                        .sort((a, b) => b.monthKey.localeCompare(a.monthKey));

                      return (
                        <table className="w-full text-[clamp(0.65rem,1vw,0.75rem)]">
                          <thead>
                            <tr className="border-b border-gray-200/80 dark:border-zinc-800 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 bg-gray-100/70 dark:bg-zinc-800/60">
                              <th className="py-2.5 px-2.5 sm:px-3 text-left font-semibold">Month</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-center font-semibold">Trips</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-center font-semibold">KMs</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-right font-semibold">Actual Salary</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-right font-semibold">Advance</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-right font-semibold">Net Pay</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-right font-semibold">Paying</th>
                              <th className="py-2.5 px-2 sm:px-2.5 text-center font-semibold">Status</th>
                              <th className="py-2.5 px-1.5 sm:px-2 text-center font-semibold w-8">Act</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-zinc-800/60">
                            {mergedStats.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-3 px-3.5 text-center text-[11px] text-gray-400 dark:text-zinc-500 italic">
                                  No trips recorded for this driver yet
                                </td>
                              </tr>
                            ) : (
                              mergedStats.map((stat) => {
                                const monthAdvs = getDriverMonthAdvances(driver, stat.monthKey);
                                const advanceSum = monthAdvs.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
                                const grossSalary = Math.round(stat.totalSalary);
                                const netSalary = grossSalary - Math.round(advanceSum);

                                return (
                                  <tr key={stat.monthKey} className="hover:bg-emerald-50/30 dark:hover:bg-emerald-950/10 transition-colors">
                                    <td className="py-2.5 px-2.5 sm:px-3 font-medium text-gray-800 dark:text-zinc-200 whitespace-nowrap">
                                      {stat.monthLabel}
                                    </td>
                                    <td className="py-2.5 px-2 sm:px-2.5 text-center font-mono font-semibold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                                      {stat.tripCount}
                                    </td>
                                    <td className="py-2.5 px-2 sm:px-2.5 text-center font-mono font-medium text-gray-700 dark:text-zinc-300 whitespace-nowrap">
                                      {stat.totalKm.toLocaleString('en-IN')}
                                    </td>
                                    <td className="py-2.5 px-2 sm:px-2.5 text-right font-mono font-semibold text-gray-800 dark:text-zinc-200 whitespace-nowrap">
                                      ₹{grossSalary.toLocaleString('en-IN')}
                                    </td>
                                    <td className="py-2.5 px-2 sm:px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                                      {advanceSum > 0 ? (
                                        <span className="text-amber-600 dark:text-amber-400">
                                          -₹{Math.round(advanceSum).toLocaleString('en-IN')}
                                        </span>
                                      ) : (
                                        <span className="text-gray-400 dark:text-zinc-600">₹0</span>
                                      )}
                                    </td>
                                    <td
                                      className={`py-2.5 px-2 sm:px-2.5 text-right font-mono font-bold whitespace-nowrap ${
                                        netSalary < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    >
                                      {netSalary < 0 ? '-' : ''}₹{Math.abs(netSalary).toLocaleString('en-IN')}
                                    </td>
                                    <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono whitespace-nowrap">
                                      {(() => {
                                        const pKey = `${driver.id}::${stat.monthKey}`;
                                        const pay = salaryPayments[pKey];
                                        if (pay?.status !== 'paid') {
                                          return <span className="text-gray-400 dark:text-zinc-600">-</span>;
                                        }
                                        const paidAmt =
                                          typeof pay.receivedAmount === 'number'
                                            ? Math.round(pay.receivedAmount)
                                            : Math.max(0, netSalary);
                                        const extra = paidAmt - Math.max(0, netSalary);
                                        return (
                                          <div className="inline-flex flex-col items-end">
                                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                              ₹{paidAmt.toLocaleString('en-IN')}
                                            </span>
                                            {extra > 0 && (
                                              <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                                +₹{extra.toLocaleString('en-IN')} extra
                                              </span>
                                            )}
                                            {extra < 0 && (
                                              <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                                ₹{Math.abs(extra).toLocaleString('en-IN')} less
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })()}
                                    </td>
                                    <td className="py-2.5 px-2 sm:px-2.5 text-center whitespace-nowrap">
                                      {salaryPayments[`${driver.id}::${stat.monthKey}`]?.status === 'paid' ? (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                                          Paid
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-900/70">
                                          Unpaid
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2 px-1.5 sm:px-2 text-center whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const isSame =
                                            activeMonthMenu?.driver.id === driver.id &&
                                            activeMonthMenu?.monthKey === stat.monthKey;
                                          if (isSame) {
                                            setActiveMonthMenu(null);
                                            return;
                                          }
                                          const rect = e.currentTarget.getBoundingClientRect();
                                          const menuH = 190;
                                          const spaceBelow = window.innerHeight - rect.bottom;
                                          const top =
                                            spaceBelow < menuH
                                              ? Math.max(8, rect.top - menuH)
                                              : rect.bottom + 4;
                                          setActiveMonthMenu({
                                            driver,
                                            monthKey: stat.monthKey,
                                            monthLabel: stat.monthLabel,
                                            netSalary,
                                            anchorTop: top,
                                            anchorRight: Math.max(8, window.innerWidth - rect.right),
                                          });
                                        }}
                                        title="Month Options"
                                        className={`p-1 rounded-md transition-colors cursor-pointer inline-flex items-center justify-center ${
                                          activeMonthMenu?.driver.id === driver.id &&
                                          activeMonthMenu?.monthKey === stat.monthKey
                                            ? 'bg-blue-600 text-white shadow-sm'
                                            : 'text-gray-400 hover:text-gray-700 dark:hover:text-zinc-200 hover:bg-gray-200/70 dark:hover:bg-zinc-700/60'
                                        }`}
                                      >
                                        <MoreVertical className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =========================================================================
          ADD DRIVER MODAL
      ========================================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <User className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Add New Driver
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddDriver} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Driver Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. M. Selvam"
                  value={formDriverName}
                  onChange={(e) => setFormDriverName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Rate per KM (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="2.50"
                  value={formRatePerKm}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setFormRatePerKm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1">
                  Salary will be calculated as: Total KMs Driven × Rate. Can be adjusted per trip.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 text-xs font-semibold text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  Save Driver
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          EDIT DRIVER MODAL
      ========================================================================= */}
      {editingDriver && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Pencil className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Edit Driver Details
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingDriver(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditDriver} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Driver Name *
                </label>
                <input
                  type="text"
                  required
                  value={formDriverName}
                  onChange={(e) => setFormDriverName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                  Rate per KM (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formRatePerKm}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setFormRatePerKm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setEditingDriver(null)}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 text-xs font-semibold text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  Update Driver
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          QUICK RATE UPDATE MODAL
      ========================================================================= */}
      {quickRateDriver && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Gauge className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Update Rate (₹/KM)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickRateDriver(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-600 dark:text-zinc-400">
              Set new default per kilometer rate for <span className="font-bold text-gray-900 dark:text-zinc-100">{quickRateDriver.name}</span>:
            </p>

            <form onSubmit={handleQuickRateSubmit} className="space-y-4">
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-500">₹</span>
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  placeholder="2.50"
                  value={quickRateValue}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setQuickRateValue(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickRateDriver(null)}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 text-xs font-semibold text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  Save Rate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          DRIVER ADVANCE PAID MODAL
      ========================================================================= */}
      {quickAdvanceDriver && (() => {
        const monthlyStats = calculateDriverMonthlyStats(quickAdvanceDriver, bills);
        const selectedStat = monthlyStats.find((s) => s.monthKey === advanceMonthKey);
        const grossSalary = Math.round(selectedStat?.totalSalary || 0);
        const monthAdvs = getDriverMonthAdvances(quickAdvanceDriver, advanceMonthKey);
        const totalAdvance = Math.round(monthAdvs.reduce((sum, a) => sum + (Number(a.amount) || 0), 0));
        const netPayable = grossSalary - totalAdvance;

        return (
          <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                      Driver Advance Paid
                    </h3>
                    <p className="text-[11px] text-gray-500 dark:text-zinc-400 font-medium">
                      {quickAdvanceDriver.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickAdvanceDriver(null)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Month Picker + Salary vs Advance Calculation */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                    Select Salary Month
                  </label>
                  <input
                    type="month"
                    value={advanceMonthKey}
                    onChange={(e) => setAdvanceMonthKey(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/60 border border-gray-200 dark:border-zinc-800 text-center">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                      Salary
                    </p>
                    <p className="text-xs sm:text-sm font-mono font-bold text-gray-900 dark:text-zinc-100 mt-0.5">
                      ₹{grossSalary.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                      Advance
                    </p>
                    <p className="text-xs sm:text-sm font-mono font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                      -₹{totalAdvance.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                      Net Pay
                    </p>
                    <p
                      className={`text-xs sm:text-sm font-mono font-extrabold mt-0.5 ${
                        netPayable < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {netPayable < 0 ? '-' : ''}₹{Math.abs(netPayable).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              {advanceError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {advanceError}
                </div>
              )}

              {/* Add Advance Form */}
              <form onSubmit={handleQuickAdvanceSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                    Advance Amount Paid (₹) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-500">₹</span>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      required
                      autoFocus
                      placeholder="e.g. 2000"
                      value={advanceAmount}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setAdvanceAmount(e.target.value)}
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1.5">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Paid via UPI / Cash"
                    value={advanceNotes}
                    onChange={(e) => setAdvanceNotes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setQuickAdvanceDriver(null)}
                    className="px-4 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 text-xs font-semibold text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={advanceSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    {advanceSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{advanceSaving ? 'Saving...' : 'Save Advance'}</span>
                  </button>
                </div>
              </form>

              {/* Existing Advances List for Selected Month */}
              {monthAdvs.length > 0 && (
                <div className="pt-3 border-t border-gray-100 dark:border-zinc-800 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                    Recorded Advances ({formatMonthLabelFromKey(advanceMonthKey)})
                  </p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {monthAdvs.map((adv) => (
                      <div
                        key={adv.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800/60 border border-gray-200/80 dark:border-zinc-800 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                            ₹{Math.round(adv.amount).toLocaleString('en-IN')}
                          </span>
                          {adv.notes && (
                            <span className="text-gray-500 dark:text-zinc-400 ml-2 truncate">
                              &bull; {adv.notes}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdvance(adv.id)}
                          title="Delete advance entry"
                          className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* =========================================================================
          DELETE CONFIRMATION MODAL
      ========================================================================= */}
      {deletingDriver && (
        <div className="fixed inset-0 !m-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Delete Driver?
              </h3>
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                Are you sure you want to delete <span className="font-bold text-gray-900 dark:text-zinc-100">{deletingDriver.name}</span>? This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingDriver(null)}
                className="flex-1 px-4 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 text-xs font-semibold text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* =========================================================================
          DRIVER SALARY PAYMENT MODAL
      ========================================================================= */}
      {salaryPayTarget && (
        <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[85] p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl max-w-md w-full shadow-2xl p-6 relative space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-zinc-100">
                    {salaryPayments[`${salaryPayTarget.driver.id}::${salaryPayTarget.monthKey}`]?.status === 'paid'
                      ? 'Edit Salary Payment'
                      : 'Mark Salary as Paid'}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400 font-mono">
                    {salaryPayTarget.driver.name} - {salaryPayTarget.monthLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSalaryPayTarget(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/70 border border-gray-200 dark:border-zinc-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gray-500 dark:text-zinc-400">Select Month</span>
                <StyledSelectDropdown
                  title="Select Salary Month"
                  value={salaryPayTarget.monthKey}
                  defaultValue=""
                  onChange={(mk) => {
                    const drvStats = calculateDriverMonthlyStats(salaryPayTarget.driver, effectiveBills);
                    const matched = drvStats.find((s) => s.monthKey === mk);
                    const adv = getDriverMonthAdvances(salaryPayTarget.driver, mk).reduce(
                      (s, a) => s + (Number(a.amount) || 0),
                      0
                    );
                    const net = Math.round(matched?.totalSalary || 0) - Math.round(adv);
                    openSalaryPaymentModal(
                      salaryPayTarget.driver,
                      mk,
                      matched?.monthLabel || formatMonthLabelFromKey(mk),
                      net
                    );
                  }}
                  options={(() => {
                    const mStats = calculateDriverMonthlyStats(salaryPayTarget.driver, effectiveBills);
                    const keys = Array.from(
                      new Set([
                        salaryPayTarget.monthKey,
                        ...mStats.map((s) => s.monthKey),
                        getCurrentMonthKey(),
                      ])
                    ).sort((a, b) => b.localeCompare(a));
                    return keys.map((mk) => ({
                      value: mk,
                      label: mStats.find((s) => s.monthKey === mk)?.monthLabel || formatMonthLabelFromKey(mk),
                    }));
                  })()}
                />
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-gray-200/70 dark:border-zinc-700/60">
                <span className="text-xs font-semibold text-gray-500 dark:text-zinc-400">Net Payable Salary</span>
                <span className="text-sm font-black font-mono text-gray-900 dark:text-zinc-100">
                  ₹ {Math.round(Math.max(0, salaryPayTarget.netSalary)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                Payment Date
              </label>
              <CustomDatePicker
                value={salaryPayDate}
                onChange={setSalaryPayDate}
                placeholder="DD-MM-YYYY"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                Amount We Are Paying
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSalaryPayAmountMode('same')}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    salaryPayAmountMode === 'same'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-gray-50 dark:bg-zinc-800 border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-zinc-300'
                  }`}
                >
                  Same as Net Pay
                </button>
                <button
                  type="button"
                  onClick={() => setSalaryPayAmountMode('different')}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    salaryPayAmountMode === 'different'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-gray-50 dark:bg-zinc-800 border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-zinc-300'
                  }`}
                >
                  Custom / Extra Amount
                </button>
              </div>
              {salaryPayAmountMode === 'different' && (
                <div className="mt-2.5 space-y-1">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={salaryPayAmountInput}
                    onChange={(e) => setSalaryPayAmountInput(e.target.value)}
                    placeholder="Enter amount paying (can be higher or lower)"
                    className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-xl text-sm font-mono font-bold text-gray-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    Actual salary remains ₹{Math.round(Math.max(0, salaryPayTarget.netSalary)).toLocaleString('en-IN')}; the amount entered here will be shown in the Paying column.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {salaryPayments[`${salaryPayTarget.driver.id}::${salaryPayTarget.monthKey}`]?.status === 'paid' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await handleMarkSalaryPending(salaryPayTarget.driver.id, salaryPayTarget.monthKey);
                    setSalaryPayTarget(null);
                  }}
                  className="px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl cursor-pointer"
                >
                  Mark Pending
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSalaryPayTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingSalaryPay}
                  onClick={handleSaveSalaryPayment}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl shadow-xs cursor-pointer"
                >
                  {isSavingSalaryPay ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* =========================================================================
          GENERATE DRIVER TRIP STATEMENT MODAL (PDF EXPORT)
      ========================================================================= */}
      {statementDriver && (
        <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[85] p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl max-w-lg w-full shadow-2xl p-6 relative space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-zinc-100">
                    Export Driver Trip Statement
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400">
                    Printable A4 PDF trip &amp; salary statement for {statementDriver.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStatementDriver(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-zinc-300 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Quick Date Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-gray-500 dark:text-zinc-400">Preset:</span>
                <button
                  type="button"
                  onClick={() => {
                    setStatementFromDate('');
                    setStatementToDate('');
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-300 cursor-pointer"
                >
                  All Dates
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    const firstDay = `01-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
                    const todayStr = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
                    setStatementFromDate(firstDay);
                    setStatementToDate(todayStr);
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-300 cursor-pointer"
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    const lastMonthDate = new Date(d.getFullYear(), d.getMonth() - 1, 1);
                    const lastMonthEnd = new Date(d.getFullYear(), d.getMonth(), 0);
                    setStatementFromDate(
                      `01-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}-${lastMonthDate.getFullYear()}`
                    );
                    setStatementToDate(
                      `${String(lastMonthEnd.getDate()).padStart(2, '0')}-${String(lastMonthEnd.getMonth() + 1).padStart(2, '0')}-${lastMonthEnd.getFullYear()}`
                    );
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-300 cursor-pointer"
                >
                  Last Month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    const past = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 14);
                    setStatementFromDate(
                      `${String(past.getDate()).padStart(2, '0')}-${String(past.getMonth() + 1).padStart(2, '0')}-${past.getFullYear()}`
                    );
                    setStatementToDate(
                      `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`
                    );
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-300 cursor-pointer"
                >
                  Last 15 Days
                </button>
              </div>

              {/* Custom Date Range Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5 block">
                    From Date
                  </label>
                  <CustomDatePicker
                    value={statementFromDate}
                    onChange={setStatementFromDate}
                    placeholder="All dates"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5 block">
                    To Date
                  </label>
                  <CustomDatePicker
                    value={statementToDate}
                    onChange={setStatementToDate}
                    placeholder="Today"
                  />
                </div>
              </div>

              {/* Vehicle Scope & Advance Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <StyledSelectDropdown
                  title="Filter Vehicle"
                  value={statementVehicleFilter}
                  defaultValue="all"
                  onChange={setStatementVehicleFilter}
                  icon={<Truck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                  options={[
                    { value: 'all', label: 'All Vehicles' },
                    ...statementVehicleOptions.map((v) => ({ value: v, label: v })),
                  ]}
                />

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={statementIncludeAdvances}
                    onChange={(e) => setStatementIncludeAdvances(e.target.checked)}
                    className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Include Advance Deduction</span>
                </label>
              </div>

              {/* Live Preview Summary */}
              <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-600 dark:text-zinc-400">Matching Trips:</span>
                  <span className="font-bold text-gray-900 dark:text-zinc-100">{statementSummary.tripCount}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-600 dark:text-zinc-400">Total Distance:</span>
                  <span className="font-mono font-bold text-gray-900 dark:text-zinc-100">
                    {statementSummary.totalKm.toLocaleString('en-IN')} KM
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-600 dark:text-zinc-400">Actual Trip Salary:</span>
                  <span className="font-mono font-bold text-gray-900 dark:text-zinc-100">
                    ₹ {Math.round(statementSummary.totalSalary).toLocaleString('en-IN')}
                  </span>
                </div>
                {statementIncludeAdvances && statementSummary.totalAdvance > 0 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-600 dark:text-zinc-400">Advances Deducted:</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      - ₹ {Math.round(statementSummary.totalAdvance).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs pt-1 border-t border-indigo-200/70 dark:border-indigo-800/60">
                  <span className="font-bold text-gray-700 dark:text-zinc-200">Net Payable:</span>
                  <span className="font-mono font-black text-indigo-700 dark:text-indigo-400 text-sm">
                    ₹ {Math.round(statementSummary.netPayable).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setStatementDriver(null)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePrintDriverStatement}
                  disabled={statementSummary.tripCount === 0 || isPrintingStatement}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isPrintingStatement ? 'Preparing...' : 'Print / Save PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          HIDDEN PRINTABLE DRIVER TRIP STATEMENT ROOT
      ========================================================================= */}
      <div style={{ display: 'none' }}>
        {statementDriver && (
          <div id="aus_driver_statement_print_root" className="statement-container">
            <div className="header-title">
              <div className="company-name">AUS TRANSPORT</div>
              <div className="report-title">DRIVER TRIP &amp; SALARY STATEMENT</div>
            </div>

            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Driver Name</span>
                <span className="meta-value">{statementDriver.name}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Vehicle Filter</span>
                <span className="meta-value">
                  {statementVehicleFilter === 'all' ? 'All Vehicles' : statementVehicleFilter}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Report Period</span>
                <span className="meta-value">
                  {statementFromDate || 'Start'} to {statementToDate || 'Current'}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Generated On</span>
                <span className="meta-value">{new Date().toLocaleString('en-IN')}</span>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th className="text-center" style={{ width: '5%' }}>S.No</th>
                  <th className="text-center" style={{ width: '11%' }}>Date</th>
                  <th style={{ width: '13%' }}>Vehicle</th>
                  <th className="text-center" style={{ width: '9%' }}>Bill #</th>
                  <th style={{ width: '25%' }}>Route / Particulars</th>
                  <th className="text-right" style={{ width: '12%' }}>KM Range</th>
                  <th className="text-right" style={{ width: '8%' }}>Run KM</th>
                  <th className="text-right" style={{ width: '7%' }}>Rate</th>
                  <th className="text-right" style={{ width: '10%' }}>Salary</th>
                </tr>
              </thead>
              <tbody>
                {statementTrips.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="text-center font-mono">{idx + 1}</td>
                    <td className="text-center font-mono font-bold">{row.date}</td>
                    <td className="font-mono font-bold">{row.vehicleNumber}</td>
                    <td className="text-center font-mono">{row.billNumber}</td>
                    <td>{row.route}</td>
                    <td className="text-right font-mono">
                      {row.startingKm}-{row.closingKm}
                    </td>
                    <td className="text-right font-mono font-bold">{row.runningKm}</td>
                    <td className="text-right font-mono">{row.driverRate.toFixed(2)}</td>
                    <td className="text-right font-mono font-bold">
                      Rs.{Math.round(row.tripSalary).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
                <tr className="totals-row">
                  <td colSpan={6} className="text-right">TOTAL ({statementSummary.tripCount} TRIPS)</td>
                  <td className="text-right font-mono">{statementSummary.totalKm.toLocaleString('en-IN')}</td>
                  <td></td>
                  <td className="text-right font-mono">
                    Rs.{Math.round(statementSummary.totalSalary).toLocaleString('en-IN')}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="summary-box">
              <div><strong>Total Distance:</strong> {statementSummary.totalKm.toLocaleString('en-IN')} KM across {statementSummary.tripCount} trips</div>
              <div><strong>Actual Trip Salary:</strong> Rs.{Math.round(statementSummary.totalSalary).toLocaleString('en-IN')}</div>
              {statementIncludeAdvances && (
                <div><strong>Advances Deducted:</strong> Rs.{Math.round(statementSummary.totalAdvance).toLocaleString('en-IN')}</div>
              )}
              <div><strong>Net Payable Salary:</strong> Rs.{Math.round(statementSummary.netPayable).toLocaleString('en-IN')}</div>
            </div>

            <div className="signature-row">
              <div className="signature-line">Driver Signature</div>
              <div className="signature-line">Authorized Signatory</div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          PER-MONTH ROW 3-DOT ACTION MENU
      ========================================================================= */}
      {activeMonthMenu && (
        <>
          <div
            className="fixed inset-0 z-[70]"
            onClick={() => setActiveMonthMenu(null)}
          />
          <div
            style={{
              position: 'fixed',
              top: `${activeMonthMenu.anchorTop}px`,
              right: `${activeMonthMenu.anchorRight}px`,
            }}
            className="w-52 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl shadow-2xl z-[75] p-1.5 space-y-0.5 text-xs animate-in fade-in-50 zoom-in-95 duration-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-2.5 py-1.5 border-b border-gray-100 dark:border-zinc-800 mb-1">
              <span className="font-bold text-gray-800 dark:text-zinc-200 block truncate">
                {activeMonthMenu.driver.name}
              </span>
              <span className="text-[10px] text-gray-400 dark:text-zinc-500 font-mono">
                {activeMonthMenu.monthLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                const { driver, monthKey, monthLabel, netSalary } = activeMonthMenu;
                setActiveMonthMenu(null);
                openSalaryPaymentModal(driver, monthKey, monthLabel, netSalary);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer text-left"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {salaryPayments[`${activeMonthMenu.driver.id}::${activeMonthMenu.monthKey}`]?.status === 'paid'
                  ? 'Edit Paid Amount / Date'
                  : 'Mark Salary as Paid'}
              </span>
            </button>

            {salaryPayments[`${activeMonthMenu.driver.id}::${activeMonthMenu.monthKey}`]?.status === 'paid' && (
              <button
                type="button"
                onClick={() => {
                  const { driver, monthKey } = activeMonthMenu;
                  setActiveMonthMenu(null);
                  handleMarkSalaryPending(driver.id, monthKey);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer text-left"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Mark as Unpaid (Pending)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const { driver, monthKey } = activeMonthMenu;
                setActiveMonthMenu(null);
                handleOpenQuickAdvance(driver);
                setAdvanceMonthKey(monthKey);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg font-semibold text-gray-700 dark:text-zinc-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer text-left"
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span>Add / Edit Advance (₹)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const { driver, monthKey } = activeMonthMenu;
                setActiveMonthMenu(null);
                handleOpenDriverStatement(driver);
                const [yStr, mStr] = monthKey.split('-');
                const y = parseInt(yStr, 10);
                const m = parseInt(mStr, 10);
                if (!Number.isNaN(y) && !Number.isNaN(m)) {
                  const lastDay = new Date(y, m, 0).getDate();
                  setStatementFromDate(`01-${String(m).padStart(2, '0')}-${y}`);
                  setStatementToDate(`${String(lastDay).padStart(2, '0')}-${String(m).padStart(2, '0')}-${y}`);
                }
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer text-left"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Export Month Trips (PDF)</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
