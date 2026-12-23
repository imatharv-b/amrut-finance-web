import React, { useState, useEffect, useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { Receipt, Trash2, Pencil, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import DataTable from '../../components/DataTable';
import ConfirmDialog from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import FormField from '../../components/FormField';
import SearchableSelect from '../../components/SearchableSelect';
import { SeasonContext } from '../../context/SeasonContext';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../lib/dateUtils';

export default function AllExpensesPage() {
  const location = useLocation();
  const { activeSeason } = useContext(SeasonContext);
  const { userRole } = useCompany();
  const canEditExpense = ['admin', 'data_entry'].includes(userRole || 'admin');

  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Edit Modal state (Admin & Data Entry)
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [parties, setParties] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [editErrors, setEditErrors] = useState({});
  const [editForm, setEditForm] = useState({
    id: '',
    date: '',
    expense_type_id: '',
    amount: '',
    paid_to: '',
    payment_mode: 'Cash',
    description: '',
    party_id: '',
    worker_id: ''
  });

  useEffect(() => {
    if (activeSeason) {
      loadExpenses();
    }
  }, [activeSeason, fromDate, toDate]);

  const loadExpenses = async () => {
    setLoading(true);
    try {
      const data = await window.db.invoke('expenses:getAll', { 
        season_id: activeSeason.id,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined
      });
      setExpenses(data || []);
    } catch (err) {
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = (expense) => {
    setSelectedExpense(expense);
    setIsConfirmOpen(true);
  };

  const openEditModal = async (expense) => {
    if (!canEditExpense) return;
    try {
      const [details, typesData, partiesData, workersData] = await Promise.all([
        window.db.invoke('expenses:getById', expense.id),
        expenseTypes.length ? Promise.resolve(null) : window.db.invoke('expenseTypes:getAll'),
        parties.length ? Promise.resolve(null) : window.db.invoke('parties:getAll'),
        workers.length ? Promise.resolve(null) : window.db.invoke('workers:getAll')
      ]);

      if (typesData) setExpenseTypes(typesData || []);
      if (partiesData) setParties((partiesData || []).map(p => ({ value: p.id, label: p.name, sublabel: p.village })));
      if (workersData) setWorkers((workersData || []).map(w => ({ value: w.id, label: w.name, sublabel: w.salary_type })));

      setEditErrors({});
      setEditForm({
        id: details.id,
        date: details.date || '',
        expense_type_id: details.expense_type_id || '',
        amount: details.amount ?? '',
        paid_to: details.paid_to || '',
        payment_mode: details.payment_mode || 'Cash',
        description: details.description || '',
        party_id: details.party_id || '',
        worker_id: details.worker_id || ''
      });
      setIsEditOpen(true);
    } catch (err) {
      toast.error('Failed to load expense details');
    }
  };

  const handleUpdateExpense = async (e) => {
    e.preventDefault();
    if (!canEditExpense) return;

    const newErrors = {};
    if (!editForm.date) newErrors.date = 'Date is required';
    if (!editForm.expense_type_id) newErrors.expense_type_id = 'Expense type is required';
    if (!editForm.amount || Number(editForm.amount) <= 0) newErrors.amount = 'Valid amount is required';

    const selectedType = expenseTypes.find(t => t.id === Number(editForm.expense_type_id));
    const isPartyType = selectedType && (selectedType.name === 'Bad Debt' || selectedType.name === 'Advance to Party' || selectedType.name === 'Amount Paid');
    const isWorkerType = selectedType && (selectedType.name === 'Worker Salary' || selectedType.name === 'Worker Advance');

    if (isPartyType && !editForm.party_id) {
      newErrors.party_id = 'Party selection is required for this expense type';
    }
    if (isWorkerType && !editForm.worker_id) {
      newErrors.worker_id = 'Worker selection is required for this expense type';
    }

    setEditErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSavingEdit(true);
    try {
      const payload = {
        date: editForm.date,
        expense_type_id: editForm.expense_type_id,
        amount: Number(editForm.amount),
        payment_mode: editForm.payment_mode,
        paid_to: editForm.paid_to,
        description: editForm.description,
        party_id: isPartyType ? editForm.party_id : null,
        worker_id: isWorkerType ? editForm.worker_id : null
      };

      if (!payload.paid_to && payload.worker_id) {
        const selectedWorker = workers.find(w => w.value === Number(payload.worker_id) || w.value === payload.worker_id);
        if (selectedWorker) {
          payload.paid_to = selectedWorker.label;
        }
      }

      await window.db.invoke('expenses:update', editForm.id, payload);
      toast.success('Expense updated successfully');
      setIsEditOpen(false);
      loadExpenses();
    } catch (err) {
      toast.error(err.message || 'Failed to update expense');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    try {
      await window.db.invoke('expenses:delete', selectedExpense.id);
      toast.success('Expense deleted successfully');
      loadExpenses();
    } catch (err) {
      toast.error('Failed to delete expense');
    } finally {
      setIsConfirmOpen(false);
      setSelectedExpense(null);
    }
  };

  const columns = [
    { 
      key: 'date', label: 'Date', sortable: true,
      render: (val) => formatDate(val)
    },
    { 
      key: 'type_name', label: 'Type', sortable: true,
      render: (val) => <span className="font-medium text-slate-700">{val || 'General'}</span>
    },
    { key: 'amount', label: 'Amount (₹)', sortable: true, render: (val) => <span className="font-semibold">₹{Number(val || 0).toFixed(2)}</span> },
    { key: 'paid_to', label: 'Paid To', sortable: true },
    { 
      key: 'payment_mode', label: 'Mode',
      render: (val) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-800">
          {val}
        </span>
      )
    },
    { key: 'description', label: 'Description', render: (val) => <span className="text-sm text-slate-500 truncate max-w-[200px] block" title={val}>{val}</span> }
  ];

  const actions = [
    ...(canEditExpense ? [{ label: 'Edit', icon: Pencil, onClick: openEditModal }] : []),
    { label: 'Delete', icon: Trash2, onClick: confirmDelete, variant: 'danger' }
  ];

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="p-6 h-full flex flex-col">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">All Expenses</h1>
          <p className="text-slate-500">
            {activeSeason?.name} | Total Expenses: <span className="text-red-600 font-semibold">₹{totalExpenses.toFixed(2)}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex flex-col">
            <span className="text-xs text-slate-500 font-medium mb-1">From Date</span>
            <input 
              type="date" 
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-xs text-slate-500 font-medium mb-1">To Date</span>
            <input 
              type="date" 
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-hidden bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col">
          <DataTable
            columns={columns}
            data={expenses}
            searchable
            initialSearch={location.state?.search || ''}
            searchPlaceholder="Search expenses by type, paid to, description..."
            loading={loading}
            emptyMessage="No expenses found for this season"
            emptyIcon={Receipt}
            actions={actions}
          />
          
          {/* Summary Footer */}
          {expenses.length > 0 && (
            <div className="bg-slate-100 p-3 sm:p-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between sm:justify-end items-center gap-2 sm:gap-6 shrink-0 z-20 rounded-b-xl">
              <span className="text-slate-800 uppercase tracking-wider text-xs font-bold text-center w-full sm:w-auto">Total Expenses:</span>
              <div className="flex justify-center sm:justify-end w-full sm:w-auto font-bold text-sm">
                <span className="text-red-700 flex flex-col items-center sm:items-end">
                  <span className="text-[10px] text-slate-500 font-normal uppercase">Amount</span>
                  ₹{totalExpenses.toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        onConfirm={handleDelete}
        onCancel={() => setIsConfirmOpen(false)}
        title="Delete Expense"
        message={`Are you sure you want to delete this expense of ₹${selectedExpense?.amount}? This action cannot be undone.`}
        confirmText="Delete"
        variant="danger"
      />

      {canEditExpense && (
        <Modal
          isOpen={isEditOpen}
          onClose={() => !savingEdit && setIsEditOpen(false)}
          title="Edit Expense"
          size="lg"
        >
          <form onSubmit={handleUpdateExpense} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Date" required error={editErrors.date}>
                <input
                  type="date"
                  value={editForm.date}
                  onChange={e => setEditForm({ ...editForm, date: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
                />
              </FormField>

              <FormField label="Expense Type" required error={editErrors.expense_type_id}>
                <select
                  value={editForm.expense_type_id}
                  onChange={e => setEditForm({ ...editForm, expense_type_id: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition bg-white"
                >
                  <option value="">Select an expense type...</option>
                  {expenseTypes.map(type => (
                    <option key={type.id} value={type.id}>{type.name}</option>
                  ))}
                </select>
              </FormField>

              {(() => {
                const selectedType = expenseTypes.find(t => t.id === Number(editForm.expense_type_id));
                if (selectedType && (selectedType.name === 'Bad Debt' || selectedType.name === 'Advance to Party' || selectedType.name === 'Amount Paid')) {
                  return (
                    <FormField label="Select Party" required error={editErrors.party_id}>
                      <SearchableSelect
                        options={parties}
                        value={editForm.party_id}
                        onChange={v => setEditForm({ ...editForm, party_id: v })}
                        placeholder="Search and select party..."
                      />
                    </FormField>
                  );
                }
                if (selectedType && (selectedType.name === 'Worker Salary' || selectedType.name === 'Worker Advance')) {
                  return (
                    <FormField label="Select Worker" required error={editErrors.worker_id}>
                      <SearchableSelect
                        options={workers}
                        value={editForm.worker_id}
                        onChange={v => setEditForm({ ...editForm, worker_id: v })}
                        placeholder="Search and select worker..."
                      />
                    </FormField>
                  );
                }
                return null;
              })()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Amount (₹)" required error={editErrors.amount}>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editForm.amount}
                  onChange={e => setEditForm({ ...editForm, amount: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
                  placeholder="0.00"
                />
              </FormField>

              <FormField label="Payment Mode">
                <div className="flex space-x-6 mt-2">
                  {['Cash', 'Bank', 'UPI'].map(mode => (
                    <label key={mode} className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="edit_payment_mode"
                        value={mode}
                        checked={editForm.payment_mode === mode}
                        onChange={e => setEditForm({ ...editForm, payment_mode: e.target.value })}
                        className="w-4 h-4 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="ml-2 text-slate-700 font-medium">{mode}</span>
                    </label>
                  ))}
                </div>
              </FormField>
            </div>

            <FormField label="Paid To (Optional)">
              <input
                type="text"
                value={editForm.paid_to}
                onChange={e => setEditForm({ ...editForm, paid_to: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
                placeholder="Name of person or vendor..."
              />
            </FormField>

            <FormField label="Description">
              <textarea
                rows="3"
                value={editForm.description}
                onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition"
                placeholder="Brief details about the expense..."
              />
            </FormField>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-3">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setIsEditOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 bg-primary-700 hover:bg-primary-800 text-white rounded-lg font-medium transition flex items-center shadow-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4 mr-2" />
                {savingEdit ? 'Updating...' : 'Update Expense'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
