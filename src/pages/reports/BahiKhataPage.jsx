import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Printer,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  CheckCircle2,
  BarChart3,
  FileSpreadsheet,
  Search,
  X
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import { formatDate } from '../../lib/dateUtils';
import { useCompany } from '../../context/CompanyContext';
import { exportBahiKhataExcel } from '../../lib/bahiKhataExcelExport';

const formatCurrency = (num) =>
  '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(num || 0));

const formatCompact = (num) => {
  const n = Number(num || 0);
  if (Math.abs(n) >= 10000000) return '₹' + (n / 10000000).toFixed(1) + 'Cr';
  if (Math.abs(n) >= 100000) return '₹' + (n / 100000).toFixed(1) + 'L';
  if (Math.abs(n) >= 1000) return '₹' + (n / 1000).toFixed(1) + 'K';
  return '₹' + Math.round(n);
};

const MODE_COLORS = {
  Cash: '#10b981',
  UPI: '#6366f1',
  Bank: '#0ea5e9',
  Cheque: '#f59e0b',
  Other: '#64748b'
};

const CATEGORY_COLORS = ['#f43f5e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#64748b'];

const matchesModeFilter = (rawMode, filterType) => {
  if (filterType === 'all') return true;
  const mode = (rawMode || 'Cash').trim().toLowerCase();
  if (filterType === 'cash') return mode === 'cash';
  return mode !== 'cash';
};

const CashFlowTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200 px-3.5 py-2.5 text-xs">
      <p className="font-bold text-slate-800 mb-1.5">{label}</p>
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="font-bold text-slate-900">{formatCurrency(entry.value)}</span>
        </div>
      ))}
    </div>
  );
};

export default function BahiKhataPage() {
  const { activeCompany } = useCompany();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [modeFilter, setModeFilter] = useState('all'); // 'all' | 'cash' | 'non_cash'
  const [searchQuery, setSearchQuery] = useState('');
  const [showCharts, setShowCharts] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [payments, setPayments] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [fromDate, toDate, activeCompany]);

  const loadData = async () => {
    setLoading(true);
    try {
      const filters = {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined
      };
      const [paymentsData, expensesData] = await Promise.all([
        window.db.invoke('payments:getAll', filters),
        window.db.invoke('expenses:getAll', filters)
      ]);
      setPayments(paymentsData || []);
      setExpenses(expensesData || []);
    } catch (err) {
      console.error('Failed to load Bahi Khata data:', err);
      toast.error('Failed to load Bahi Khata data');
    } finally {
      setLoading(false);
    }
  };

  const incomingRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (payments || [])
      .filter((p) => matchesModeFilter(p.mode, modeFilter))
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .map((p) => {
        const descParts = [
          p.party_name || 'Unknown Party',
          p.payment_type && p.payment_type !== 'Payment from Party' && p.payment_type !== 'Receipt from Party'
            ? `(${p.payment_type})`
            : '',
          p.remarks ? `- ${p.remarks}` : ''
        ].filter(Boolean);
        return {
          id: p.id,
          date: p.date,
          amount: Number(p.amount || 0),
          type: p.mode || 'Cash',
          description: descParts.join(' ')
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.description.toLowerCase().includes(q) ||
          row.type.toLowerCase().includes(q) ||
          formatDate(row.date).toLowerCase().includes(q) ||
          String(row.amount).includes(q)
        );
      });
  }, [payments, modeFilter, searchQuery]);

  const outgoingRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (expenses || [])
      .filter((e) => matchesModeFilter(e.payment_mode, modeFilter))
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .map((e) => {
        const descParts = [
          e.type_name || 'Expense',
          e.paid_to || e.party_name ? `- ${e.paid_to || e.party_name}` : '',
          e.description ? `(${e.description})` : ''
        ].filter(Boolean);
        return {
          id: e.id,
          date: e.date,
          amount: Number(e.amount || 0),
          type: e.payment_mode || 'Cash',
          category: e.type_name || 'General',
          description: descParts.join(' ')
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.description.toLowerCase().includes(q) ||
          row.type.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q) ||
          formatDate(row.date).toLowerCase().includes(q) ||
          String(row.amount).includes(q)
        );
      });
  }, [expenses, modeFilter, searchQuery]);

  const totalIncoming = useMemo(
    () => incomingRows.reduce((sum, r) => sum + r.amount, 0),
    [incomingRows]
  );
  const totalOutgoing = useMemo(
    () => outgoingRows.reduce((sum, r) => sum + r.amount, 0),
    [outgoingRows]
  );

  // A = Total Incoming, B = Total Outgoing, B1 = A - B (Cash in Hand / Difference Amount), C = A = B + B1
  const cashInHand = totalIncoming - totalOutgoing;
  const balancedIncomingTotal = totalIncoming;
  const balancedOutgoingTotal = totalOutgoing + cashInHand;
  const isMatched = Math.abs(balancedIncomingTotal - balancedOutgoingTotal) < 0.01;

  // Cash flow trend data (by day if range <= 45 days, else by month)
  const cashFlowChartData = useMemo(() => {
    const useDaily =
      fromDate &&
      toDate &&
      Math.abs(new Date(toDate) - new Date(fromDate)) / (1000 * 60 * 60 * 24) <= 45;

    const bucketMap = {};
    const getKeyAndLabel = (dateStr) => {
      if (!dateStr) return { key: 'unknown', label: 'Unknown' };
      if (useDaily) {
        return { key: dateStr, label: formatDate(dateStr) };
      }
      const [y, m] = dateStr.split('-');
      const d = new Date(Number(y), Number(m) - 1, 1);
      return {
        key: `${y}-${m}`,
        label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      };
    };

    incomingRows.forEach((r) => {
      const { key, label } = getKeyAndLabel(r.date);
      if (!bucketMap[key]) bucketMap[key] = { key, label, incoming: 0, outgoing: 0 };
      bucketMap[key].incoming += r.amount;
    });

    outgoingRows.forEach((r) => {
      const { key, label } = getKeyAndLabel(r.date);
      if (!bucketMap[key]) bucketMap[key] = { key, label, incoming: 0, outgoing: 0 };
      bucketMap[key].outgoing += r.amount;
    });

    return Object.values(bucketMap).sort((a, b) => a.key.localeCompare(b.key));
  }, [incomingRows, outgoingRows, fromDate, toDate]);

  // Mode split data (Incoming + Outgoing volume by mode)
  const modeBreakdownData = useMemo(() => {
    const modeMap = {};
    const add = (modeRaw, amt) => {
      const key = modeRaw || 'Cash';
      modeMap[key] = (modeMap[key] || 0) + amt;
    };
    incomingRows.forEach((r) => add(r.type, r.amount));
    outgoingRows.forEach((r) => add(r.type, r.amount));
    return Object.entries(modeMap)
      .map(([name, value]) => ({
        name,
        value,
        color: MODE_COLORS[name] || MODE_COLORS.Other
      }))
      .sort((a, b) => b.value - a.value);
  }, [incomingRows, outgoingRows]);

  // Top Outgoing Expense Categories
  const expenseCategoryData = useMemo(() => {
    const catMap = {};
    outgoingRows.forEach((r) => {
      catMap[r.category] = (catMap[r.category] || 0) + r.amount;
    });
    return Object.entries(catMap)
      .map(([name, value], idx) => ({
        name,
        value,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [outgoingRows]);

  const maxRows = Math.max(incomingRows.length, outgoingRows.length, 8);
  const rowIndices = Array.from({ length: maxRows }, (_, i) => i);

  const typeLabel =
    modeFilter === 'cash'
      ? 'Cash'
      : modeFilter === 'non_cash'
        ? 'UPI, Online and Cheque'
        : 'Cash / UPI, Online and Cheque';

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      await exportBahiKhataExcel({
        companyName: activeCompany?.name || 'AMRUT BIOCHEM',
        fromDate,
        toDate,
        typeLabel,
        searchQuery,
        incomingRows,
        outgoingRows
      });
      toast.success('Bahi Khata Excel exported!');
    } catch (err) {
      console.error('Excel export failed:', err);
      toast.error('Failed to export Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 bg-slate-50 print:bg-white print:p-0">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Bahi Khata</h1>
            <p className="text-sm text-slate-500">Incoming (आवक) &amp; Outgoing (जावक) Cash Book &amp; Analytics</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(fromDate || toDate) && (
            <button
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="px-3 py-2 bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg text-sm font-medium transition"
            >
              Show All Dates
            </button>
          )}
          <button
            onClick={() => setShowCharts((prev) => !prev)}
            className={`flex items-center gap-2 px-3.5 py-2 border rounded-lg text-sm font-medium transition ${
              showCharts
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            {showCharts ? 'Hide Charts' : 'Show Charts'}
          </button>
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-sm font-medium transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={handleExportExcel}
            disabled={loading || exporting}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition shadow-sm disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exporting ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-sm font-medium transition shadow-sm"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Incoming (A)</p>
            <p className="text-xl font-extrabold text-emerald-700 mt-1">{formatCurrency(totalIncoming)}</p>
            <p className="text-xs text-slate-500 mt-0.5">{incomingRows.length} receipts</p>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
            <ArrowDownLeft className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Outgoing (B)</p>
            <p className="text-xl font-extrabold text-rose-700 mt-1">{formatCurrency(totalOutgoing)}</p>
            <p className="text-xs text-slate-500 mt-0.5">{outgoingRows.length} expenses</p>
          </div>
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
            <ArrowUpRight className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Cash in Hand (B1 = A - B)</p>
            <p className={`text-xl font-extrabold mt-1 ${cashInHand >= 0 ? 'text-amber-700' : 'text-red-700'}`}>
              {formatCurrency(cashInHand)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {totalIncoming > 0 ? `${Math.round((cashInHand / totalIncoming) * 100)}% net retained` : 'Difference amount'}
            </p>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Account Match (C)</p>
            <p className="text-xl font-extrabold text-slate-800 mt-1">{formatCurrency(balancedIncomingTotal)}</p>
            <p className={`text-xs font-semibold mt-0.5 ${isMatched ? 'text-emerald-600' : 'text-red-600'}`}>
              {isMatched ? 'A = B + B1 Matched' : 'Check entries'}
            </p>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Analytics Charts Section */}
      {showCharts && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:hidden">
          {/* Bar Chart: Incoming vs Outgoing */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-800">Incoming vs Outgoing Trend</h2>
                <p className="text-xs text-slate-400">Comparison of receipts and expenses over time</p>
              </div>
            </div>
            {cashFlowChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={cashFlowChartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CashFlowTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="incoming" name="Incoming (आवक)" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="outgoing" name="Outgoing (जावक)" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-sm text-slate-400">
                No chart data for the selected filters.
              </div>
            )}
          </div>

          {/* Right Column: Payment Mode & Top Expense Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-800">Mode &amp; Expense Mix</h2>
              <p className="text-xs text-slate-400 mb-3">Volume by payment mode</p>
            </div>
            {modeBreakdownData.length > 0 ? (
              <div className="flex items-center gap-3">
                <div className="w-[140px] h-[140px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={modeBreakdownData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={38}
                        outerRadius={60}
                        paddingAngle={3}
                      >
                        {modeBreakdownData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  {modeBreakdownData.map((m) => (
                    <div key={m.name} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                        {m.name}
                      </span>
                      <span className="font-bold text-slate-800">{formatCompact(m.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-[140px] flex items-center justify-center text-xs text-slate-400">No mode data</div>
            )}

            {/* Top Outgoing Categories */}
            {expenseCategoryData.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Top Outgoing Categories
                </p>
                <div className="space-y-1.5">
                  {expenseCategoryData.slice(0, 3).map((cat) => (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 truncate max-w-[150px]" title={cat.name}>
                        {cat.name}
                      </span>
                      <span className="font-bold text-rose-600">{formatCompact(cat.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bahi Khata Sheet Container */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-300 overflow-hidden print:shadow-none print:border-slate-800">
        {/* Top Filter Row matching UI/UX format + Search */}
        <div className="grid grid-cols-1 md:grid-cols-6 border-b border-slate-300 bg-slate-50 text-sm">
          <div className="flex items-center gap-2 px-3 py-2.5 border-b md:border-b-0 md:border-r border-slate-300">
            <span className="font-bold text-slate-700 whitespace-nowrap">From Date :</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 print:border-0 print:bg-transparent"
            />
          </div>

          <div className="flex items-center gap-2 px-3 py-2.5 border-b md:border-b-0 md:border-r border-slate-300">
            <span className="font-bold text-slate-700 whitespace-nowrap">To Date :</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 print:border-0 print:bg-transparent"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2 px-3 py-2.5 border-b md:border-b-0 md:border-r border-slate-300">
            <span className="font-bold text-slate-700 whitespace-nowrap">Type :</span>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-800 font-medium text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 print:hidden"
            >
              <option value="all">Cash / UPI, Online and Cheque (All)</option>
              <option value="cash">Cash Only</option>
              <option value="non_cash">UPI, Online and Cheque</option>
            </select>
            <span className="hidden print:inline font-medium text-slate-800">{typeLabel}</span>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 px-3 py-2.5 print:hidden">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search party, description, type, amount..."
                className="w-full pl-8 pr-7 py-1 border border-slate-300 rounded bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Two-column Scrollable Ledger Table with Sticky Header & Footer */}
        <div className="overflow-auto max-h-[620px] print:max-h-none print:overflow-visible">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-20 shadow-sm">
              {/* Section Headers: INCOMING (आवक) | OUTGOING (जावक) */}
              <tr className="border-b border-slate-300">
                <th
                  colSpan={4}
                  className="py-2.5 px-3 text-center font-extrabold text-base tracking-wide text-emerald-700 bg-emerald-50 border-r-2 border-slate-400"
                >
                  INCOMING (आवक)
                </th>
                <th
                  colSpan={4}
                  className="py-2.5 px-3 text-center font-extrabold text-base tracking-wide text-rose-700 bg-rose-50"
                >
                  OUTGOING (जावक)
                </th>
              </tr>

              {/* Column Headers */}
              <tr className="border-b-2 border-slate-400 bg-slate-100 text-slate-700 font-bold text-xs uppercase">
                <th className="py-2 px-2.5 border-r border-slate-300 w-24 text-left bg-slate-100">Date</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-28 text-right bg-slate-100">Amount</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-20 text-center bg-slate-100">Type</th>
                <th className="py-2 px-3 border-r-2 border-slate-400 text-left bg-slate-100">Description / Party</th>

                <th className="py-2 px-2.5 border-r border-slate-300 w-24 text-left bg-slate-100">Date</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-28 text-right bg-slate-100">Amount</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-20 text-center bg-slate-100">Type</th>
                <th className="py-2 px-3 text-left bg-slate-100">Description / Party</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    Loading Bahi Khata entries...
                  </td>
                </tr>
              ) : (
                rowIndices.map((idx) => {
                  const inc = incomingRows[idx];
                  const out = outgoingRows[idx];
                  return (
                    <tr key={idx} className="border-b border-slate-200 hover:bg-slate-50/70">
                      {/* Incoming Side */}
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-600 whitespace-nowrap h-8">
                        {inc ? formatDate(inc.date) : ''}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {inc ? formatCurrency(inc.amount) : ''}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-center whitespace-nowrap">
                        {inc ? (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {inc.type}
                          </span>
                        ) : (
                          ''
                        )}
                      </td>
                      <td className="py-1.5 px-3 border-r-2 border-slate-400 text-slate-800 max-w-[260px] truncate" title={inc?.description || ''}>
                        {inc ? inc.description : ''}
                      </td>

                      {/* Outgoing Side */}
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-600 whitespace-nowrap h-8">
                        {out ? formatDate(out.date) : ''}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-semibold text-rose-700 whitespace-nowrap">
                        {out ? formatCurrency(out.amount) : ''}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-center whitespace-nowrap">
                        {out ? (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                            {out.type}
                          </span>
                        ) : (
                          ''
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-slate-800 max-w-[260px] truncate" title={out?.description || ''}>
                        {out ? out.description : ''}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Sticky Totals & Cash in Hand Reconciliation Footer */}
            <tfoot className="sticky bottom-0 z-20 bg-slate-50 border-t-2 border-slate-400 text-sm shadow-[0_-2px_6px_rgba(0,0,0,0.06)]">
              {/* Row 1: Total A | Total B */}
              <tr className="border-b border-slate-300 font-bold bg-slate-50">
                <td className="py-2 px-2.5 border-r border-slate-300 text-slate-700">Total (A) :</td>
                <td className="py-2 px-2.5 border-r border-slate-300 text-right text-emerald-700 text-base">
                  {formatCurrency(totalIncoming)}
                </td>
                <td className="py-2 px-2.5 border-r border-slate-300"></td>
                <td className="py-2 px-3 border-r-2 border-slate-400 text-xs text-slate-500 font-normal">
                  {incomingRows.length} Incoming entry(ies)
                </td>

                <td className="py-2 px-2.5 border-r border-slate-300 text-slate-700">Total (B) :</td>
                <td className="py-2 px-2.5 border-r border-slate-300 text-right text-rose-700 text-base">
                  {formatCurrency(totalOutgoing)}
                </td>
                <td className="py-2 px-2.5 border-r border-slate-300"></td>
                <td className="py-2 px-3 text-xs text-slate-500 font-normal">
                  {outgoingRows.length} Outgoing entry(ies)
                </td>
              </tr>

              {/* Row 2: B1 Cash in Hand (Difference Amount) (A - B) */}
              <tr className="border-b border-slate-300 bg-amber-50">
                <td className="py-2 px-2.5 border-r border-slate-300"></td>
                <td className="py-2 px-2.5 border-r border-slate-300"></td>
                <td className="py-2 px-2.5 border-r border-slate-300"></td>
                <td className="py-2 px-3 border-r-2 border-slate-400 font-semibold text-slate-600 text-xs">
                  A = C
                </td>

                <td className="py-2 px-2.5 border-r border-slate-300 font-bold text-slate-700">B1 :</td>
                <td
                  className={`py-2 px-2.5 border-r border-slate-300 text-right font-bold text-base ${
                    cashInHand >= 0 ? 'text-amber-700' : 'text-red-700'
                  }`}
                >
                  {formatCurrency(cashInHand)}
                </td>
                <td className="py-2 px-2.5 border-r border-slate-300"></td>
                <td className="py-2 px-3 font-bold text-slate-800">
                  Cash in Hand (Difference Amount) <span className="text-slate-500 font-medium">(A - B)</span>
                </td>
              </tr>

              {/* Row 3: C = C (THIS SHOULD BE EQUAL) */}
              <tr className="bg-slate-100 font-extrabold text-base">
                <td className="py-2.5 px-2.5 border-r border-slate-300 text-slate-800">C :</td>
                <td className="py-2.5 px-2.5 border-r border-slate-300 text-right text-slate-900">
                  {formatCurrency(balancedIncomingTotal)}
                </td>
                <td className="py-2.5 px-2.5 border-r border-slate-300"></td>
                <td className="py-2.5 px-3 border-r-2 border-slate-400 text-right text-xs font-bold">
                  <span className={isMatched ? 'text-emerald-700' : 'text-red-600'}>
                    &larr; {isMatched ? 'MATCHED (A = C)' : 'MISMATCH'}
                  </span>
                </td>

                <td className="py-2.5 px-2.5 border-r border-slate-300 text-slate-800">C :</td>
                <td className="py-2.5 px-2.5 border-r border-slate-300 text-right text-slate-900">
                  {formatCurrency(balancedOutgoingTotal)}
                </td>
                <td className="py-2.5 px-2.5 border-r border-slate-300"></td>
                <td className="py-2.5 px-3 text-xs font-bold text-slate-700">
                  (B + B1){' '}
                  <span className={`ml-2 ${isMatched ? 'text-emerald-700' : 'text-red-600'}`}>
                    &rarr; {isMatched ? 'ACCOUNT MATCHED' : 'CHECK ENTRIES'}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
