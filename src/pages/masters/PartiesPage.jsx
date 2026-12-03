import React, { useState, useEffect, useRef } from 'react';
import { Users, Edit, Trash2, ChevronDown, ChevronRight, FileText, Star, ShieldAlert, Upload, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import FormField from '../../components/FormField';
import { useNavigate } from 'react-router-dom';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../lib/dateUtils';
import * as XLSX from 'xlsx';

const parseCSV = (text) => {
  const lines = [];
  let row = [];
  let inQuotes = false;
  let currentValue = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentValue += '"';
        i++; // skip next quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(currentValue.trim());
      currentValue = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      row.push(currentValue.trim());
      if (row.length > 1 || row[0] !== '') {
        lines.push(row);
      }
      row = [];
      currentValue = '';
    } else {
      currentValue += char;
    }
  }
  if (currentValue !== '' || row.length > 0) {
    row.push(currentValue.trim());
    lines.push(row);
  }
  return lines;
};

export default function PartiesPage() {
  const navigate = useNavigate();
  const { userRole } = useCompany();
  const fileInputRef = useRef(null);
  const [parties, setParties] = useState([]);
  const [associates, setAssociates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [selectedParty, setSelectedParty] = useState(null);
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [ledgers, setLedgers] = useState({});
  const [formData, setFormData] = useState({
    name: '', owner_name: '', village: '', taluka: '', district: '',
    mobile: '', gstin: '', opening_balance: '', associate_name: '', rating: 'B'
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadParties();
  }, []);

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleExportCSV = () => {
    const headers = ['Name', 'Owner Name', 'Village', 'Taluka', 'District', 'Mobile', 'GSTIN', 'Opening Balance', 'Rating'];
    const csvRows = parties.map(p => [
      `"${(p.name || '').replace(/"/g, '""')}"`,
      `"${(p.owner_name || '').replace(/"/g, '""')}"`,
      `"${(p.village || '').replace(/"/g, '""')}"`,
      `"${(p.taluka || '').replace(/"/g, '""')}"`,
      `"${(p.district || '').replace(/"/g, '""')}"`,
      `"${(p.mobile || '').replace(/"/g, '""')}"`,
      `"${(p.gstin || '').replace(/"/g, '""')}"`,
      `"${(p.opening_balance || 0)}"`,
      `"${(p.rating || 'B').replace(/"/g, '""')}"`
    ].join(','));
    
    const csvContent = [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Parties_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBusy = () => {
    const rows = parties.map(p => ({
      'AccountName': (p.name || '').trim().toUpperCase(),
      'GroupName': 'Sundry Debtors',
      'State': 'Maharashtra',
      'StateCode': '27',
      'GSTIN': p.gstin || '',
      'OpeningBalance': Number(p.opening_balance || 0),
      'DrCr': 'Dr'
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const colWidths = Object.keys(rows[0] || {}).map(key => ({
      wch: Math.max(key.length, ...rows.map(r => String(r[key] || '').length)) + 2
    }));
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Accounts');
    XLSX.writeFile(wb, `Busy_Export_Parties.xlsx`);
    toast.success('Exported to Busy format successfully!');
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const loadToast = toast.loading('Importing parties, please wait...');
      try {
        const text = evt.target.result;
        const rows = parseCSV(text);
        if (rows.length < 2) {
          toast.error('The CSV file is empty or invalid.', { id: loadToast });
          return;
        }

        const headers = rows[0].map(h => h.toLowerCase().trim().replace(/[\s_]/g, ''));
        // Find indexes of fields
        const nameIdx = headers.findIndex(h => h.includes('name') || h.includes('kendra') || h.includes('party'));
        const ownerIdx = headers.findIndex(h => h.includes('owner') || h.includes('proprietor'));
        const villageIdx = headers.findIndex(h => h.includes('village') || h.includes('city') || h.includes('town'));
        const talukaIdx = headers.findIndex(h => h.includes('taluka') || h.includes('tehsil'));
        const districtIdx = headers.findIndex(h => h.includes('district'));
        const mobileIdx = headers.findIndex(h => h.includes('mobile') || h.includes('phone') || h.includes('contact'));
        const gstinIdx = headers.findIndex(h => h.includes('gst') || h.includes('gstin'));
        const balanceIdx = headers.findIndex(h => h.includes('balance') || h.includes('opening'));
        const associateIdx = headers.findIndex(h => h.includes('associate'));
        const ratingIdx = headers.findIndex(h => h.includes('rating'));

        if (nameIdx === -1) {
          toast.error('Could not find a "Name" column in the CSV. Please ensure your header row has a column named "Name" or "Krishi Kendra".', { id: loadToast });
          return;
        }

        let importCount = 0;
        let skipCount = 0;
        
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row.length === 0 || !row[nameIdx]) {
            skipCount++;
            continue;
          }

          const partyData = {
            name: row[nameIdx],
            owner_name: ownerIdx !== -1 ? row[ownerIdx] : '',
            village: villageIdx !== -1 ? row[villageIdx] : '',
            taluka: talukaIdx !== -1 ? row[talukaIdx] : '',
            district: districtIdx !== -1 ? row[districtIdx] : '',
            mobile: mobileIdx !== -1 ? row[mobileIdx] : '',
            gstin: gstinIdx !== -1 ? row[gstinIdx] : '',
            opening_balance: balanceIdx !== -1 ? (Number(row[balanceIdx]) || 0) : 0,
            associate_name: associateIdx !== -1 ? row[associateIdx] : '',
            rating: ratingIdx !== -1 ? (row[ratingIdx].toUpperCase() || 'B') : 'B'
          };

          // Basic validation for rating
          if (!['A+', 'A', 'B', 'C', 'D'].includes(partyData.rating)) {
            partyData.rating = 'B';
          }

          await window.db.invoke('parties:add', partyData);
          importCount++;
        }

        toast.success(`Successfully imported ${importCount} parties!${skipCount > 0 ? ` (Skipped ${skipCount} empty rows)` : ''}`, { id: loadToast });
        loadParties();
      } catch (err) {
        toast.error('Failed to parse or import CSV: ' + err.message, { id: loadToast });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const loadParties = async () => {
    setLoading(true);
    try {
      const data = await window.db.invoke('parties:getAll');
      setParties(data || []);
      const assocData = await window.db.invoke('associates:getAll');
      setAssociates(assocData || []);
    } catch (err) {
      toast.error('Failed to load parties');
    } finally {
      setLoading(false);
    }
  };

  const loadLedger = async (partyId) => {
    try {
      const data = await window.db.invoke('parties:getLedger', partyId);
      setLedgers(prev => ({ ...prev, [partyId]: data.entries || [] }));
    } catch (err) {
      toast.error('Failed to load mini ledger');
    }
  };

  const handleRowClick = (row) => {
    const newExpanded = new Set(expandedRows);
    if (expandedRows.has(row.id)) {
      newExpanded.delete(row.id);
    } else {
      newExpanded.add(row.id);
      if (!ledgers[row.id]) {
        loadLedger(row.id);
      }
    }
    setExpandedRows(newExpanded);
  };

  const openModal = (party = null) => {
    setSelectedParty(party);
    if (party) {
      setFormData({
        name: party.name || '',
        owner_name: party.owner_name || '',
        village: party.village || '',
        taluka: party.taluka || '',
        district: party.district || '',
        mobile: party.mobile || '',
        gstin: party.gstin || '',
        opening_balance: party.opening_balance || 0,
        associate_name: party.associate_name || '',
        rating: party.rating || 'B',
        party_type: party.party_type || 'Dealer'
      });
    } else {
      setFormData({
        name: '', owner_name: '', village: '', taluka: '', district: '',
        mobile: '', gstin: '', opening_balance: '', associate_name: '', rating: 'B', party_type: 'Dealer'
      });
    }
    setErrors({});
    setIsModalOpen(true);
  };

  const confirmDelete = (party) => {
    setSelectedParty(party);
    setIsConfirmOpen(true);
  };

  const handleDelete = async () => {
    try {
      await window.db.invoke('parties:delete', selectedParty.id);
      toast.success('Party deleted successfully');
      loadParties();
    } catch (err) {
      toast.error('Failed to delete party');
    } finally {
      setIsConfirmOpen(false);
      setSelectedParty(null);
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = 'Party name is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      const dataToSave = { ...formData, opening_balance: Number(formData.opening_balance) || 0 };
      if (selectedParty) {
        await window.db.invoke('parties:update', { id: selectedParty.id, ...dataToSave });
        toast.success('Party updated successfully');
      } else {
        await window.db.invoke('parties:add', dataToSave);
        toast.success('Party added successfully');
      }
      setIsModalOpen(false);
      loadParties();
    } catch (err) {
      toast.error('Failed to save party');
    }
  };

  const columns = [
    {
      key: 'expand', label: '', width: '40px',
      render: (_, row) => (
        expandedRows.has(row.id) ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />
      )
    },
    { 
      key: 'name', label: 'Name', sortable: true,
      render: (val, row) => (
        <div className="flex items-center space-x-2">
          <span>{val}</span>
          {row.party_type === 'Worker' && (
            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-full border border-blue-200">Worker</span>
          )}
          {row.party_type === 'Vendor' && (
            <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-bold rounded-full border border-purple-200">Vendor</span>
          )}
          {row.party_type === 'Other' && (
            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded-full border border-slate-200">Other</span>
          )}
        </div>
      )
    },
    { key: 'owner_name', label: 'Owner Name', sortable: true },
    { key: 'village', label: 'Village', sortable: true },
    { key: 'district', label: 'District', sortable: true },
    { key: 'associate_name', label: 'Associate', sortable: true, render: (val) => val || '-' },
    { key: 'mobile', label: 'Mobile' },
    {
      key: 'rating', label: 'Rating', sortable: true,
      render: (val) => {
        const ratingConfig = {
          'A+': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', label: 'A+ Excellent' },
          'A': { bg: 'bg-green-100', text: 'text-green-800', border: 'border-green-300', label: 'A Good' },
          'B': { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-300', label: 'B Average' },
          'C': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', label: 'C Below Avg' },
          'D': { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-300', label: 'D Delay' },
        };
        const config = ratingConfig[val] || ratingConfig['B'];
        return (
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${config.bg} ${config.text} ${config.border}`}>
            {val === 'D' && <ShieldAlert className="w-3 h-3 mr-1" />}
            {val === 'A+' && <Star className="w-3 h-3 mr-1" />}
            {config.label}
          </span>
        );
      }
    },
    { 
      key: 'balance', label: 'Balance (₹)', sortable: true,
      render: (val) => {
        const numVal = Number(val || 0);
        return (
          <span className={numVal > 0 ? 'text-red-600 font-medium' : 'text-green-600 font-medium'}>
            {numVal > 0 ? `₹${numVal.toFixed(2)}` : numVal === 0 ? '₹0.00' : `₹${Math.abs(numVal).toFixed(2)} (Adv)`}
          </span>
        );
      }
    }
  ];

  const canManageParties = ['admin', 'accountant', 'data_entry', 'finance_manager'].includes(userRole);

  const actions = canManageParties ? [
    { label: 'Edit', icon: Edit, onClick: openModal },
    { label: 'Delete', icon: Trash2, onClick: confirmDelete, variant: 'danger' }
  ] : [];

  const totalOutstanding = parties.reduce((acc, p) => acc + (p.party_type !== 'Other' && Number(p.balance || 0) > 0 ? Number(p.balance || 0) : 0), 0);

  return (
    <div className="p-6 h-full flex flex-col">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Parties</h1>
          <p className="text-slate-500">Total Parties: {parties.length}{userRole === 'admin' && <> | Total Outstanding: <span className="text-red-600 font-semibold">₹{totalOutstanding.toFixed(2)}</span></>}</p>
        </div>
        <div className="flex gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".csv"
            className="hidden"
          />
          {canManageParties && (
            <>
              <button
                onClick={handleExportCSV}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-lg font-medium transition flex items-center shadow-sm"
              >
                <Download className="w-4 h-4 mr-2" />
                Export CSV
              </button>
              <button
                onClick={handleExportBusy}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition flex items-center shadow-sm"
              >
                <Download className="w-4 h-4 mr-2" />
                Export to Busy
              </button>
              <button
                onClick={handleImportClick}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-lg font-medium transition flex items-center shadow-sm"
              >
                <Upload className="w-4 h-4 mr-2" />
                Import CSV
              </button>
              <button
                onClick={() => openModal()}
                className="px-4 py-2 bg-primary-700 hover:bg-primary-800 text-white rounded-lg font-medium transition flex items-center shadow-sm"
              >
                <Users className="w-4 h-4 mr-2" />
                Add Party
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-hidden bg-white rounded-xl shadow-sm border border-slate-200">
        <DataTable
          columns={columns}
          data={parties}
          searchable
          searchPlaceholder="Search parties by name, village, mobile..."
          loading={loading}
          emptyMessage="No parties found"
          emptyIcon={Users}
          actions={actions}
          onRowClick={handleRowClick}
          renderMobileCard={(row) => {
            const outBalance = Number(row.balance || 0);
            return (
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col gap-2 relative">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-slate-800">{row.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{row.village} {row.district ? `(${row.district})` : ''}</p>
                  </div>
                  {row.party_type === 'Worker' && (
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-full border border-blue-200">Worker</span>
                  )}
                  {row.party_type === 'Vendor' && (
                    <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-bold rounded-full border border-purple-200">Vendor</span>
                  )}
                  {row.party_type === 'Other' && (
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded-full border border-slate-200">Other</span>
                  )}
                </div>
                
                <div className="flex items-center justify-between mt-1">
                  {row.mobile ? (
                    <a href={`tel:${row.mobile}`} className="text-sm text-primary-600 hover:text-primary-800 font-medium" onClick={(e) => e.stopPropagation()}>
                      📞 {row.mobile}
                    </a>
                  ) : (
                    <span className="text-sm text-slate-400">No Mobile</span>
                  )}
                  
                  <div className="text-right">
                    <p className="text-xs text-slate-500 mb-0.5">Outstanding</p>
                    <span className={`font-bold ${outBalance > 0 ? 'text-red-600' : outBalance < 0 ? 'text-emerald-600' : 'text-slate-600'}`}>
                      ₹ {Math.abs(outBalance).toFixed(2)} {outBalance > 0 ? 'Dr' : outBalance < 0 ? 'Cr' : ''}
                    </span>
                  </div>
                </div>
                
                {/* Rating Badge */}
                <div className="mt-1">
                  {(() => {
                    const ratingConfig = {
                      'A+': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', label: 'A+ Excellent' },
                      'A': { bg: 'bg-green-100', text: 'text-green-800', border: 'border-green-300', label: 'A Good' },
                      'B': { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-300', label: 'B Average' },
                      'C': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', label: 'C Below Avg' },
                      'D': { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-300', label: 'D Delay' },
                    };
                    const val = row.rating || 'B';
                    const config = ratingConfig[val] || ratingConfig['B'];
                    return (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${config.bg} ${config.text} ${config.border}`}>
                        {val === 'D' && <ShieldAlert className="w-3 h-3 mr-1" />}
                        {val === 'A+' && <Star className="w-3 h-3 mr-1" />}
                        {config.label}
                      </span>
                    )
                  })()}
                </div>

                {row.latest_remark && (
                  <p className="text-xs text-slate-500 italic mt-1 line-clamp-1 border-t border-slate-100 pt-2">
                    Note: {row.latest_remark}
                  </p>
                )}

                {expandedRows.has(row.id) && (
                  <div className="mt-3 pt-3 border-t border-slate-200">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="font-semibold text-slate-700 text-sm">Recent Ledger</h4>
                      <button
                        onClick={(e) => { e.stopPropagation(); navigate(`/payments/ledger?party=${row.id}`); }}
                        className="text-xs text-primary-600 hover:text-primary-800 flex items-center bg-primary-50 px-2 py-1 rounded"
                      >
                        <FileText className="w-3 h-3 mr-1" /> Full Ledger
                      </button>
                    </div>
                    {ledgers[row.id] ? (
                      <div className="space-y-2">
                        {ledgers[row.id].length > 0 ? ledgers[row.id].map((entry, idx) => (
                          <div key={idx} className="bg-slate-50 p-2 rounded-lg text-xs flex justify-between items-center border border-slate-100">
                            <div>
                              <span className="text-slate-500 block mb-0.5">{formatDate(entry.date)}</span>
                              <span className="font-medium text-slate-800">{entry.ref}</span>
                            </div>
                            <div className="text-right">
                              {entry.debit > 0 ? (
                                <span className="text-red-600 font-bold block">₹{entry.debit.toFixed(2)} Dr</span>
                              ) : entry.credit > 0 ? (
                                <span className="text-emerald-600 font-bold block">₹{entry.credit.toFixed(2)} Cr</span>
                              ) : null}
                              <span className="text-slate-400 text-[10px]">Bal: ₹{Math.abs(entry.balance || 0).toFixed(2)} {Number(entry.balance || 0) > 0 ? 'Dr' : 'Cr'}</span>
                            </div>
                          </div>
                        )) : (
                          <div className="text-center text-slate-500 text-xs py-2">No recent transactions</div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center py-2">
                        <div className="w-4 h-4 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          }}
          renderExpandedRow={(row) => (
            <div className="p-4 bg-slate-50 border-t border-slate-200 ml-10">
              <div className="flex justify-between items-center mb-4">
                <h4 className="font-semibold text-slate-700">Recent Ledger Entries</h4>
                <button
                  onClick={(e) => { e.stopPropagation(); navigate(`/payments/ledger?party=${row.id}`); }}
                  className="text-sm text-primary-600 hover:text-primary-800 flex items-center"
                >
                  <FileText className="w-4 h-4 mr-1" /> View Full Ledger
                </button>
              </div>
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-100">
                  <tr>
                    <th className="px-4 py-2 rounded-l-md">Date</th>
                    <th className="px-4 py-2">Ref</th>
                    <th className="px-4 py-2">Debit (₹)</th>
                    <th className="px-4 py-2">Credit (₹)</th>
                    <th className="px-4 py-2 rounded-r-md">Balance (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgers[row.id] ? (
                    ledgers[row.id].slice(-5).map((entry, idx) => (
                      <tr key={idx} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-2">{entry.date}</td>
                        <td className="px-4 py-2">{entry.ref}</td>
                        <td className="px-4 py-2">{entry.debit > 0 ? entry.debit.toFixed(2) : '-'}</td>
                        <td className="px-4 py-2">{entry.credit > 0 ? entry.credit.toFixed(2) : '-'}</td>
                        <td className="px-4 py-2 font-medium">{entry.balance.toFixed(2)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan="5" className="px-4 py-2 text-center text-slate-500">Loading ledger...</td></tr>
                  )}
                  {ledgers[row.id] && ledgers[row.id].length === 0 && (
                    <tr><td colSpan="5" className="px-4 py-2 text-center text-slate-500">No transactions found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        />
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={selectedParty ? 'Edit Party' : 'Add Party'} size="lg">
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField label="Party Name" required error={errors.name} className="col-span-2">
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
              placeholder="e.g. Kisan Krishi Kendra"
            />
          </FormField>
          <FormField label="Owner Name">
            <input
              type="text"
              value={formData.owner_name}
              onChange={e => setFormData({ ...formData, owner_name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
          </FormField>
          <FormField label="Party Type">
            <select
              value={formData.party_type}
              onChange={e => setFormData({ ...formData, party_type: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition bg-white"
            >
              <option value="Dealer">Dealer</option>
              <option value="Vendor">Vendor/Supplier</option>
              <option value="Other">Other</option>
            </select>
          </FormField>
          <FormField label="Mobile">
            <input
              type="text"
              value={formData.mobile}
              onChange={e => setFormData({ ...formData, mobile: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
          </FormField>
          <FormField label="Village">
            <input
              type="text"
              value={formData.village}
              onChange={e => setFormData({ ...formData, village: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
          </FormField>
          <FormField label="Taluka">
            <input
              type="text"
              value={formData.taluka}
              onChange={e => setFormData({ ...formData, taluka: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
          </FormField>
          <FormField label="District">
            <input
              type="text"
              value={formData.district}
              onChange={e => setFormData({ ...formData, district: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
          </FormField>
          <FormField label="Associate Name">
            <select
              value={formData.associate_name}
              onChange={e => setFormData({ ...formData, associate_name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition bg-white"
            >
              <option value="">-- Select Associate --</option>
              {associates.filter(a => a.is_active).map(a => (
                <option key={a.id} value={a.name}>{a.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="GSTIN">
            <input
              type="text"
              value={formData.gstin}
              onChange={e => setFormData({ ...formData, gstin: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
          </FormField>
          <FormField label="Opening Balance (₹)" className="col-span-2">
            <input
              type="number"
              step="0.01"
              value={formData.opening_balance}
              onChange={e => setFormData({ ...formData, opening_balance: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
            />
            <p className="text-xs text-slate-500 mt-1">Positive amount means party owes you money.</p>
          </FormField>

          <FormField label="Party Rating" className="col-span-2">
            <div className="flex gap-2 mt-1">
              {[
                { value: 'A+', label: 'A+', sublabel: 'Excellent', color: 'emerald' },
                { value: 'A', label: 'A', sublabel: 'Good', color: 'green' },
                { value: 'B', label: 'B', sublabel: 'Average', color: 'blue' },
                { value: 'C', label: 'C', sublabel: 'Below Avg', color: 'amber' },
                { value: 'D', label: 'D', sublabel: 'Delay', color: 'red' },
              ].map(r => {
                const isSelected = formData.rating === r.value;
                const colorMap = {
                  emerald: isSelected ? 'bg-emerald-600 text-white border-emerald-700 shadow-lg shadow-emerald-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
                  green: isSelected ? 'bg-green-600 text-white border-green-700 shadow-lg shadow-green-200' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100',
                  blue: isSelected ? 'bg-blue-600 text-white border-blue-700 shadow-lg shadow-blue-200' : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
                  amber: isSelected ? 'bg-amber-500 text-white border-amber-600 shadow-lg shadow-amber-200' : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
                  red: isSelected ? 'bg-red-600 text-white border-red-700 shadow-lg shadow-red-200' : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100',
                };
                return (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setFormData({ ...formData, rating: r.value })}
                    className={`flex-1 py-2.5 px-3 rounded-lg border-2 font-bold text-center transition-all duration-200 ${colorMap[r.color]} ${isSelected ? 'scale-105 ring-2 ring-offset-1 ring-' + r.color + '-400' : ''}`}
                  >
                    <div className="text-lg">{r.label}</div>
                    <div className={`text-[10px] font-medium ${isSelected ? 'opacity-90' : 'opacity-70'}`}>{r.sublabel}</div>
                  </button>
                );
              })}
            </div>
          </FormField>
          
          <div className="col-span-2 flex justify-end space-x-3 mt-4">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-primary-700 hover:bg-primary-800 text-white rounded-lg font-medium transition"
            >
              Save Party
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        onConfirm={handleDelete}
        onCancel={() => setIsConfirmOpen(false)}
        title="Delete Party"
        message={`Are you sure you want to delete ${selectedParty?.name}? This action cannot be undone.`}
        confirmText="Delete"
        variant="danger"
      />
    </div>
  );
}
