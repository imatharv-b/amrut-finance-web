import React, { useState, useEffect, useMemo } from 'react';
import { BookOpen, Printer, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDate } from '../../lib/dateUtils';
import { useCompany } from '../../context/CompanyContext';

const formatCurrency = (num) =>
  '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(num || 0));

const matchesModeFilter = (rawMode, filterType) => {
  if (filterType === 'all') return true;
  const mode = (rawMode || 'Cash').trim().toLowerCase();
  if (filterType === 'cash') return mode === 'cash';
  // UPI, Online and Cheque (non-cash modes)
  return mode !== 'cash';
};

export default function BahiKhataPage() {
  const { activeCompany } = useCompany();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [modeFilter, setModeFilter] = useState('all'); // 'all' | 'cash' | 'non_cash'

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
      });
  }, [payments, modeFilter]);

  const outgoingRows = useMemo(() => {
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
          description: descParts.join(' ')
        };
      });
  }, [expenses, modeFilter]);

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

  const maxRows = Math.max(incomingRows.length, outgoingRows.length, 10);
  const rowIndices = Array.from({ length: maxRows }, (_, i) => i);

  const typeLabel =
    modeFilter === 'cash'
      ? 'Cash'
      : modeFilter === 'non_cash'
        ? 'UPI, Online and Cheque'
        : 'Cash / UPI, Online and Cheque';

  return (
    <div className="p-4 sm:p-6 h-full flex flex-col bg-slate-50 overflow-y-auto print:bg-white print:p-0">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 print:hidden">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Bahi Khata</h1>
            <p className="text-sm text-slate-500">Incoming (आवक) &amp; Outgoing (जावक) Cash Book</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-sm font-medium transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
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

      {/* Bahi Khata Sheet Container */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-300 overflow-hidden print:shadow-none print:border-slate-800">
        {/* Top Filter Row matching UI/UX format */}
        <div className="grid grid-cols-1 md:grid-cols-4 border-b border-slate-300 bg-slate-50 text-sm">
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

          <div className="md:col-span-2 flex items-center gap-2 px-3 py-2.5">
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
        </div>

        {/* Two-column Ledger Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              {/* Section Headers: INCOMING (आवक) | OUTGOING (जावक) */}
              <tr className="border-b border-slate-300">
                <th
                  colSpan={4}
                  className="py-2.5 px-3 text-center font-extrabold text-base tracking-wide text-emerald-700 bg-emerald-50/70 border-r-2 border-slate-400"
                >
                  INCOMING (आवक)
                </th>
                <th
                  colSpan={4}
                  className="py-2.5 px-3 text-center font-extrabold text-base tracking-wide text-rose-700 bg-rose-50/70"
                >
                  OUTGOING (जावक)
                </th>
              </tr>

              {/* Column Headers */}
              <tr className="border-b-2 border-slate-400 bg-slate-100 text-slate-700 font-bold text-xs uppercase">
                <th className="py-2 px-2.5 border-r border-slate-300 w-24 text-left">Date</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-28 text-right">Amount</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-20 text-center">Type</th>
                <th className="py-2 px-3 border-r-2 border-slate-400 text-left">Description / Party</th>

                <th className="py-2 px-2.5 border-r border-slate-300 w-24 text-left">Date</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-28 text-right">Amount</th>
                <th className="py-2 px-2.5 border-r border-slate-300 w-20 text-center">Type</th>
                <th className="py-2 px-3 text-left">Description / Party</th>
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

            {/* Totals & Cash in Hand Reconciliation Footer */}
            <tfoot className="bg-slate-50 border-t-2 border-slate-400 text-sm">
              {/* Row 1: Total A | Total B */}
              <tr className="border-b border-slate-300 font-bold">
                <td className="py-2.5 px-2.5 border-r border-slate-300 text-slate-700">Total (A) :</td>
                <td className="py-2.5 px-2.5 border-r border-slate-300 text-right text-emerald-700 text-base">
                  {formatCurrency(totalIncoming)}
                </td>
                <td className="py-2.5 px-2.5 border-r border-slate-300"></td>
                <td className="py-2.5 px-3 border-r-2 border-slate-400 text-xs text-slate-500 font-normal">
                  {incomingRows.length} Incoming entry(ies)
                </td>

                <td className="py-2.5 px-2.5 border-r border-slate-300 text-slate-700">Total (B) :</td>
                <td className="py-2.5 px-2.5 border-r border-slate-300 text-right text-rose-700 text-base">
                  {formatCurrency(totalOutgoing)}
                </td>
                <td className="py-2.5 px-2.5 border-r border-slate-300"></td>
                <td className="py-2.5 px-3 text-xs text-slate-500 font-normal">
                  {outgoingRows.length} Outgoing entry(ies)
                </td>
              </tr>

              {/* Row 2: B1 Cash in Hand (Difference Amount) (A - B) */}
              <tr className="border-b border-slate-300 bg-amber-50/50">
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
                <td className="py-3 px-2.5 border-r border-slate-300 text-slate-800">C :</td>
                <td className="py-3 px-2.5 border-r border-slate-300 text-right text-slate-900">
                  {formatCurrency(balancedIncomingTotal)}
                </td>
                <td className="py-3 px-2.5 border-r border-slate-300"></td>
                <td className="py-3 px-3 border-r-2 border-slate-400 text-right text-xs font-bold">
                  <span className={isMatched ? 'text-emerald-700' : 'text-red-600'}>
                    &larr; {isMatched ? 'MATCHED (A = C)' : 'MISMATCH'}
                  </span>
                </td>

                <td className="py-3 px-2.5 border-r border-slate-300 text-slate-800">C :</td>
                <td className="py-3 px-2.5 border-r border-slate-300 text-right text-slate-900">
                  {formatCurrency(balancedOutgoingTotal)}
                </td>
                <td className="py-3 px-2.5 border-r border-slate-300"></td>
                <td className="py-3 px-3 text-xs font-bold text-slate-700">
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
