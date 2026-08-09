import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useCompany } from './CompanyContext';
import { FloatRequest, Owner, Personnel } from '../types';
import { 
  getFloatRequests, 
  confirmFloatRequest, 
  completeFloatRequest, 
  rejectFloatReturn,
  getPendingDays,
  getStatusBadgeInfo,
  getTotalReturned
} from '../utils/floatManagement';
import { getPhoto } from '../utils/db';
import { ownersList } from '../data';
import { 
  Banknote, 
  Search, 
  Filter, 
  CheckCircle, 
  Clock, 
  AlertTriangle, 
  LogOut, 
  User, 
  Building,
  RefreshCw,
  Image as ImageIcon,
  Check,
  X,
  XCircle,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface FloatManagerViewProps {
  onLogout: () => void;
}

export default function FloatManagerView({ onLogout }: FloatManagerViewProps) {
  const { user } = useAuth();
  const { companyName } = useCompany();

  const [requests, setRequests] = useState<FloatRequest[]>([]);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [personnelList, setPersonnelList] = useState<Personnel[]>([]);
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Confirmed' | 'Returned' | 'Completed'>('All');
  
  // Image modal state
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Reject confirmation modal state
  const [confirmRejectTarget, setConfirmRejectTarget] = useState<FloatRequest | null>(null);

  // Load data
  const loadData = () => {
    const allRequests = getFloatRequests();
    setRequests(allRequests);

    // Owners
    try {
      const savedOwners = localStorage.getItem('ownersList');
      if (savedOwners) {
        setOwners(JSON.parse(savedOwners));
      } else {
        setOwners(ownersList);
      }
    } catch {
      setOwners(ownersList);
    }

    // Personnel
    try {
      const savedPersonnel = localStorage.getItem('personnelList');
      if (savedPersonnel) {
        setPersonnelList(JSON.parse(savedPersonnel));
      }
    } catch {
      setPersonnelList([]);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-TZ', {
      style: 'currency',
      currency: 'TZS',
      maximumFractionDigits: 0
    }).format(amount);
  };

  // Resolve owner name
  const getOwnerName = (ownerId: string) => {
    const owner = owners.find(o => o.id === ownerId);
    return owner ? owner.name : `Owner ${ownerId}`;
  };

  // Filter requests
  const filteredRequests = requests.filter(r => {
    const ownerName = getOwnerName(r.ownerId).toLowerCase();
    const matchesSearch = ownerName.includes(searchTerm.toLowerCase()) || r.ownerId.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Action handlers
  const handleConfirm = (r: FloatRequest) => {
    const manager = personnelList.find(p => p.id === selectedManagerId);
    const mId = manager ? manager.id : (user?.email || 'float_manager');
    const mName = manager ? manager.name : (user?.name || 'Float Manager');

    confirmFloatRequest(r.id, mId, mName);
    loadData();
  };

  const handleComplete = (r: FloatRequest) => {
    if (getTotalReturned(r) !== r.requestedAmount) {
      alert(`Cannot complete float request: Returned amount (${formatCurrency(getTotalReturned(r))}) does not match requested amount (${formatCurrency(r.requestedAmount)}).`);
      return;
    }

    const manager = personnelList.find(p => p.id === selectedManagerId);
    const mId = manager ? manager.id : (user?.email || 'float_manager');
    const mName = manager ? manager.name : (user?.name || 'Float Manager');

    completeFloatRequest(r.id, mId, mName);
    loadData();
  };

  const handleReject = (r: FloatRequest) => {
    setConfirmRejectTarget(r);
  };

  // View receipt photo
  const handleViewReceipt = async (receiptPhotoId: string) => {
    try {
      const photo = await getPhoto(receiptPhotoId);
      if (photo && photo.imageData) {
        setPreviewPhoto(photo.imageData);
      } else {
        alert('Receipt image not found in local storage.');
      }
    } catch {
      alert('Failed to load receipt photo.');
    }
  };

  // Stats calculation
  const totalCount = requests.length;
  const pendingCount = requests.filter(r => r.status === 'Pending').length;
  const returnedCount = requests.filter(r => r.status === 'Returned').length;
  const completedCount = requests.filter(r => r.status === 'Completed').length;

  return (
    <div className="min-h-screen bg-brand-bg font-sans selection:bg-brand-primary selection:text-white">
      {/* Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-brand-gray-border bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Banknote className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-brand-primary uppercase tracking-tight text-sm">{companyName}</span>
                <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Float Manager Portal
                </span>
              </div>
              <p className="text-[11px] text-brand-text-variant">Float Request & Disbursement Governance</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <User className="h-4 w-4 text-slate-500" />
              <span className="font-semibold text-brand-text">{user?.name || 'Float Manager'}</span>
            </div>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Top Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-brand-gray-border bg-white p-5 shadow-ambient flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-brand-text-variant uppercase tracking-wider">Total Requests</p>
              <p className="text-2xl font-black text-brand-primary mt-1">{totalCount}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-blue-50 text-brand-primary flex items-center justify-center">
              <FileText className="h-6 w-6" />
            </div>
          </div>

          <div className="rounded-2xl border border-brand-gray-border bg-white p-5 shadow-ambient flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-brand-text-variant uppercase tracking-wider">Pending Action</p>
              <p className="text-2xl font-black text-amber-600 mt-1">{pendingCount}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="h-6 w-6" />
            </div>
          </div>

          <div className="rounded-2xl border border-brand-gray-border bg-white p-5 shadow-ambient flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-brand-text-variant uppercase tracking-wider">Awaiting Final Confirm</p>
              <p className="text-2xl font-black text-indigo-600 mt-1">{returnedCount}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <RefreshCw className="h-6 w-6" />
            </div>
          </div>

          <div className="rounded-2xl border border-brand-gray-border bg-white p-5 shadow-ambient flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-brand-text-variant uppercase tracking-wider">Completed</p>
              <p className="text-2xl font-black text-emerald-600 mt-1">{completedCount}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle className="h-6 w-6" />
            </div>
          </div>
        </div>

        {/* Toolbar: Filters, Manager Attribution, Refresh */}
        <div className="rounded-2xl border border-brand-gray-border bg-white p-4 shadow-ambient space-y-4 md:space-y-0 md:flex md:items-center md:justify-between md:gap-4">
          <div className="flex-1 flex flex-col sm:flex-row gap-3">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-brand-text-variant" />
              <input
                type="text"
                placeholder="Search owner name or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-xl bg-[#f0f2f5] pl-9 pr-4 py-2 text-xs text-brand-text border border-transparent outline-none focus:border-brand-primary focus:bg-white transition-all"
              />
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {(['All', 'Pending', 'Confirmed', 'Returned', 'Completed'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-brand-primary text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Personnel Manager Attribution Dropdown */}
          {personnelList.length > 0 && (
            <div className="flex items-center gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-brand-gray-border">
              <label className="text-xs font-bold text-brand-text-variant shrink-0">Attributed Manager:</label>
              <select
                value={selectedManagerId}
                onChange={(e) => setSelectedManagerId(e.target.value)}
                className="rounded-xl border border-brand-gray-border bg-white px-3 py-1.5 text-xs font-semibold text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="">{user?.name || 'Float Manager (Logged in)'}</option>
                {personnelList
                  .filter(p => p.title?.toLowerCase().includes('manager'))
                  .map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.title})</option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Requests List Table / Cards */}
        <div className="rounded-2xl border border-brand-gray-border bg-white shadow-ambient overflow-hidden">
          <div className="px-6 py-4 border-b border-brand-gray-border flex items-center justify-between bg-slate-50">
            <h3 className="font-bold text-sm text-brand-text">Float Request Management Ledger</h3>
            <span className="text-xs font-semibold text-brand-text-variant">{filteredRequests.length} record(s)</span>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-12 text-center text-brand-text-variant">
              <Banknote className="h-12 w-12 mx-auto text-slate-300 mb-3" />
              <p className="font-bold text-sm text-brand-text">No float requests found</p>
              <p className="text-xs mt-1">There are no float requests matching your current filters.</p>
            </div>
          ) : (
            <div className="divide-y divide-brand-gray-border">
              {filteredRequests.map((r) => {
                const badge = getStatusBadgeInfo(r);
                const pendingDays = getPendingDays(r);
                const isMismatch = r.status === 'Returned' && getTotalReturned(r) !== r.requestedAmount;

                return (
                  <div key={r.id} className="p-6 hover:bg-slate-50/50 transition-colors space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      {/* Left: Owner & Request Details */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-base text-brand-text">{getOwnerName(r.ownerId)}</span>
                          <span className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-bold border ${badge.badgeClass}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-text-variant">
                          <span>Owner ID: <code className="font-mono text-brand-text">{r.ownerId}</code></span>
                          <span>•</span>
                          <span>Requested: <strong className="text-brand-text">{new Date(r.requestedAt).toLocaleDateString()}</strong></span>
                          <span>•</span>
                          <span>Age: <strong className="text-brand-text">{pendingDays} day(s) pending</strong></span>
                        </div>
                      </div>

                      {/* Right: Amounts & Action Buttons */}
                      <div className="flex items-center gap-4 flex-wrap">
                        <div className="text-right">
                          <p className="text-xs font-bold text-brand-text-variant uppercase tracking-wider">Requested</p>
                          <p className="text-lg font-black text-brand-primary">{formatCurrency(r.requestedAmount)}</p>
                        </div>

                        {r.returnEntries && r.returnEntries.length > 0 && (
                          <div className="text-right pl-4 border-l border-brand-gray-border">
                            <p className="text-xs font-bold text-brand-text-variant uppercase tracking-wider">Returned</p>
                            <p className={`text-lg font-black ${isMismatch ? 'text-rose-600' : 'text-emerald-700'}`}>
                              {formatCurrency(getTotalReturned(r))}
                            </p>
                          </div>
                        )}

                        {/* Action Buttons */}
                        <div className="flex items-center gap-2 ml-2">
                          {r.status === 'Pending' && (
                            <button
                              onClick={() => handleConfirm(r)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
                            >
                              <Check className="h-4 w-4" />
                              Confirm Request
                            </button>
                          )}

                          {r.status === 'Returned' && (
                            <>
                              <button
                                onClick={() => handleComplete(r)}
                                disabled={isMismatch}
                                title={isMismatch ? 'Cannot complete: Returned amount does not match requested amount.' : 'Complete float request'}
                                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                                  isMismatch
                                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                    : 'bg-brand-primary hover:bg-brand-primary-light text-white shadow-sm'
                                }`}
                              >
                                <CheckCircle className="h-4 w-4" />
                                Complete Request
                              </button>
                              {isMismatch && (
                                <button
                                  onClick={() => handleReject(r)}
                                  title="Reject return and request owner to resubmit correct amount"
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 transition-colors cursor-pointer shadow-xs"
                                >
                                  <XCircle className="h-4 w-4 text-rose-600" />
                                  Reject & Request Resubmission
                                </button>
                              )}
                            </>
                          )}

                          {r.returnEntries?.map(e => e.receiptPhotoId && (
                            <button
                              key={e.id}
                              onClick={() => handleViewReceipt(e.receiptPhotoId!)}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                            >
                              <ImageIcon className="h-4 w-4 text-brand-primary" />
                              View Receipt ({e.channel === 'Other' ? (e.channelOther || 'Other') : e.channel})
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Additional Metadata / Warnings */}
                    {(r.confirmedByManagerName || (r.returnEntries && r.returnEntries.length > 0) || isMismatch || r.rejectedAt) && (
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-brand-text-variant gap-2">
                        <div className="flex flex-wrap items-center gap-4">
                          {r.confirmedByManagerName && (
                            <span>Attributed Manager: <strong className="text-brand-text">{r.confirmedByManagerName}</strong></span>
                          )}
                          {r.returnEntries && r.returnEntries.length > 0 && (
                            <span>
                              Deposit Channels: <strong className="text-brand-text">
                                {r.returnEntries.map(e => e.channel === 'Other' ? (e.channelOther || 'Other') : e.channel).join(', ')}
                              </strong>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {/* Rejection History Audit Note */}
                          {r.rejectedAt && (
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 px-3 py-1 rounded-lg border border-amber-200">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                              Previous return rejected on {new Date(r.rejectedAt).toLocaleDateString()}{r.rejectedByManagerName ? ` by ${r.rejectedByManagerName}` : ''}
                            </div>
                          )}

                          {/* Mismatch Reconciliation Gate Alert */}
                          {isMismatch && (
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 px-3 py-1 rounded-lg border border-rose-200">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              Amount Mismatch Gate: Completion blocked until returned amount ({formatCurrency(getTotalReturned(r))}) equals requested ({formatCurrency(r.requestedAmount)}).
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Receipt Photo Modal */}
      <AnimatePresence>
        {previewPhoto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-brand-gray-border">
                <h3 className="font-bold text-base text-brand-text">Deposit Receipt Image</h3>
                <button
                  onClick={() => setPreviewPhoto(null)}
                  className="rounded-full p-1 hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex justify-center bg-slate-100 rounded-2xl p-2 overflow-hidden border border-slate-200">
                <img
                  src={previewPhoto}
                  alt="Deposit Receipt"
                  className="max-h-96 object-contain rounded-xl"
                />
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setPreviewPhoto(null)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 font-bold text-xs rounded-xl text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Reject Confirmation Modal */}
        {confirmRejectTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl"
            >
              <h3 className="font-bold text-base text-brand-text">Reject This Return?</h3>
              <p className="text-sm text-brand-text-variant">
                This will clear the submitted return of {formatCurrency(getTotalReturned(confirmRejectTarget))} and ask {getOwnerName(confirmRejectTarget.ownerId)} to resubmit the correct amount. This cannot be undone.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setConfirmRejectTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    const manager = personnelList.find(p => p.id === selectedManagerId);
                    const mId = manager ? manager.id : (user?.email || 'float_manager');
                    const mName = manager ? manager.name : (user?.name || 'Float Manager');
                    rejectFloatReturn(confirmRejectTarget.id, mId, mName);
                    setConfirmRejectTarget(null);
                    loadData();
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-xs text-white cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
