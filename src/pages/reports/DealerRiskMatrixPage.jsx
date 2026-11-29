import { useState, useEffect, useContext } from 'react'
import { SeasonContext } from '../../context/SeasonContext'
import LoadingSpinner from '../../components/LoadingSpinner'
import EmptyState from '../../components/EmptyState'
import { AlertTriangle, FileSpreadsheet } from 'lucide-react'
import { exportToExcel } from '../../lib/excelExport'

const formatCurrency = (num) => '₹' + new Intl.NumberFormat('en-IN').format(Math.round(num || 0))

const getPartyRiskMeta = (party) => {
  let daysSincePay = null
  if (party.lastPaymentDate) {
    daysSincePay = Math.floor((new Date() - new Date(party.lastPaymentDate)) / (1000 * 60 * 60 * 24))
  }

  let riskLevel = 'Medium'
  let riskColor = 'text-amber-600 bg-amber-50 border-amber-200'
  if (party.outstanding > 100000 && (daysSincePay === null || daysSincePay > 60)) {
    riskLevel = 'High'
    riskColor = 'text-rose-600 bg-rose-50 border-rose-200'
  } else if (party.outstanding < 20000 || (daysSincePay !== null && daysSincePay < 30)) {
    riskLevel = 'Low'
    riskColor = 'text-emerald-600 bg-emerald-50 border-emerald-200'
  }

  return { daysSincePay, riskLevel, riskColor }
}

export default function DealerRiskMatrixPage() {
  const { activeSeason, allSeasons } = useContext(SeasonContext)
  const targetSeason = activeSeason || allSeasons?.[0] || null
  const [topRisks, setTopRisks] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!targetSeason) {
      setLoading(false)
      return
    }
    const fetchData = async () => {
      setLoading(true)
      try {
        const result = await window.db.invoke('analytics:getHubData', targetSeason.id)
        setTopRisks(result?.topRisks || [])
      } catch (err) {
        console.error('Dealer risk matrix fetch error:', err)
        setTopRisks(null)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [targetSeason])

  const handleExportRiskMatrix = () => {
    if (!topRisks || !targetSeason) return

    const exportData = topRisks.map((party) => {
      const { daysSincePay, riskLevel } = getPartyRiskMeta(party)
      return {
        name: party.name,
        outstanding: party.outstanding,
        last_payment: party.lastPaymentDate
          ? new Date(party.lastPaymentDate).toLocaleDateString('en-IN') + ` (${daysSincePay} days ago)`
          : 'No payments recorded',
        days_15: party.aging?.days_15 || 0,
        month_1: party.aging?.month_1 || 0,
        month_2: party.aging?.month_2 || 0,
        month_3: party.aging?.month_3 || 0,
        above_3_months: party.aging?.above_3_months || 0,
        risk: riskLevel
      }
    })

    const columns = [
      { key: 'name', label: 'Dealer Name', width: 35 },
      { key: 'outstanding', label: 'Outstanding Balance', isCurrency: true, width: 20 },
      { key: 'last_payment', label: 'Last Payment', width: 25 },
      { key: 'days_15', label: 'Last 15 Days', isCurrency: true, width: 15 },
      { key: 'month_1', label: '1 Month', isCurrency: true, width: 15 },
      { key: 'month_2', label: '2 Months', isCurrency: true, width: 15 },
      { key: 'month_3', label: '3 Months', isCurrency: true, width: 15 },
      { key: 'above_3_months', label: '> 3 Months', isCurrency: true, width: 15 },
      { key: 'risk', label: 'Risk Level', width: 15 }
    ]

    exportToExcel({
      title: 'Dealer Risk Matrix - ' + targetSeason.name,
      columns,
      data: exportData,
      valueKey: 'outstanding',
      accentColor: 'E11D48',
      filename: 'Dealer_Risk_Matrix_' + targetSeason.name.replace(/\s+/g, '_')
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <LoadingSpinner />
      </div>
    )
  }

  if (!targetSeason) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="No Active Season"
        message="Please select or create an active season to view the Dealer Risk Matrix."
      />
    )
  }

  if (!topRisks) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="No Data Available"
        message="Failed to load dealer risk data for the active season."
      />
    )
  }

  return (
    <div className="space-y-6 p-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-50 rounded-xl">
              <AlertTriangle className="w-6 h-6 text-rose-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">Dealer Risk Matrix</h1>
              <p className="text-xs text-slate-400 mt-0.5">All outstanding accounts and payment pending aging</p>
            </div>
          </div>
          <button
            onClick={handleExportRiskMatrix}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 font-semibold transition-colors text-sm border border-emerald-200"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
        </div>

        <div className="overflow-x-auto max-h-[calc(100vh-230px)] rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm whitespace-nowrap relative">
            <thead className="bg-slate-50 text-slate-600 font-semibold sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-4 py-3 bg-slate-50">Dealer Name</th>
                <th className="px-4 py-3 bg-slate-50">Outstanding</th>
                <th className="px-4 py-3 bg-slate-50">Last Payment</th>
                <th className="px-4 py-3 bg-slate-50">Last 15 Days</th>
                <th className="px-4 py-3 bg-slate-50">1 Month</th>
                <th className="px-4 py-3 bg-slate-50">2 Months</th>
                <th className="px-4 py-3 bg-slate-50">3 Months</th>
                <th className="px-4 py-3 bg-slate-50">&gt; 3 Months</th>
                <th className="px-4 py-3 bg-slate-50">Risk Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topRisks.map((party) => {
                const { daysSincePay, riskLevel, riskColor } = getPartyRiskMeta(party)

                return (
                  <tr key={party.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-800">{party.name}</td>
                    <td className="px-4 py-3 font-bold text-slate-800">{formatCurrency(party.outstanding)}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {party.lastPaymentDate
                        ? new Date(party.lastPaymentDate).toLocaleDateString('en-IN') + ` (${daysSincePay} days ago)`
                        : 'No payments'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{party.aging?.days_15 > 0 ? formatCurrency(party.aging.days_15) : '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{party.aging?.month_1 > 0 ? formatCurrency(party.aging.month_1) : '-'}</td>
                    <td className="px-4 py-3 text-amber-600 font-medium">{party.aging?.month_2 > 0 ? formatCurrency(party.aging.month_2) : '-'}</td>
                    <td className="px-4 py-3 text-rose-500 font-medium">{party.aging?.month_3 > 0 ? formatCurrency(party.aging.month_3) : '-'}</td>
                    <td className="px-4 py-3 font-bold text-rose-600">{party.aging?.above_3_months > 0 ? formatCurrency(party.aging.above_3_months) : '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${riskColor}`}>
                        {riskLevel}
                      </span>
                    </td>
                  </tr>
                )
              })}
              {topRisks.length === 0 && (
                <tr>
                  <td colSpan="9" className="px-4 py-8 text-center text-slate-400">No outstanding risk data found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
