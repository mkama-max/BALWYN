import React, { useState, useEffect } from 'react';
import { FloatRequest, FloatReturnEntry, Personnel } from '../types';
import {
  getFloatRequestsForOwner, createFloatRequest, confirmFloatRequest,
  submitFloatReturn, completeFloatRequest, rejectFloatReturn, getPendingDays,
  getTotalReturned
} from '../utils/floatManagement';
import { savePhoto, getPhoto } from '../utils/db';
import { Banknote, X, Camera, CheckCircle2, AlertTriangle, Clock, FileText, XCircle } from 'lucide-react';

interface FloatManagementPanelProps {
  ownerId: string;
  isAdmin: boolean;
  embedded?: boolean;
}

interface DraftReturnRow {
  channel: 'CRDB' | 'YAS' | 'NBC' | 'Other';
  channelOther: string;
  amount: string;
  receiptFile: string | null;
}

export default function FloatManagementPanel({ ownerId, isAdmin, embedded = false }: FloatManagementPanelProps) {
  const [requests, setRequests] = useState<FloatRequest[]>(() => getFloatRequestsForOwner(ownerId));
  const [managers, setManagers] = useState<Personnel[]>([]);
  const [showPanel, setShowPanel] = useState(embedded);
  const [mode, setMode] = useState<'menu' | 'request' | 'return' | null>(null);
  const [amountInput, setAmountInput] = useState('');

  const emptyRow = (): DraftReturnRow => ({ channel: 'CRDB', channelOther: '', amount: '', receiptFile: null });
  const [returnRows, setReturnRows] = useState<DraftReturnRow[]>([emptyRow()]);
  const [returnValidationError, setReturnValidationError] = useState('');

  const [confirmManagerId, setConfirmManagerId] = useState('');
  const [activeConfirmRequestId, setActiveConfirmRequestId] = useState<string | null>(null);
  const [confirmRejectTarget, setConfirmRejectTarget] = useState<{ request: FloatRequest; managerId: string; managerName: string } | null>(null);
  const [receiptPreviews, setReceiptPreviews] = useState<Record<string, string>>({});

  useEffect(() => {
    const saved = localStorage.getItem('personnelList');
    const all: Personnel[] = saved ? JSON.parse(saved) : [];
    setManagers(all.filter(p => (p.title || '').toUpperCase() === 'MANAGER'));
  }, []);

  useEffect(() => {
    requests.forEach(async (r) => {
      for (const entry of r.returnEntries || []) {
        if (entry.receiptPhotoId && !receiptPreviews[entry.receiptPhotoId]) {
          try {
            const photo = await getPhoto(entry.receiptPhotoId);
            if (photo?.imageData) {
              setReceiptPreviews(prev => ({ ...prev, [entry.receiptPhotoId!]: photo.imageData }));
            }
          } catch (e) {
            console.error('Failed to load receipt photo', e);
          }
        }
      }
    });
  }, [requests]);

  const refresh = () => setRequests(getFloatRequestsForOwner(ownerId));

  const pendingRequest = requests.find(r => r.status === 'Pending');
  const confirmedRequest = requests.find(r => r.status === 'Confirmed');
  const hasActiveRequest = requests.some(r => r.status !== 'Completed');

  const handleSubmitRequest = () => {
    const amt = parseFloat(amountInput);
    if (!amt || amt <= 0) return;
    createFloatRequest(ownerId, amt);
    setAmountInput('');
    setMode(null);
    refresh();
  };

  const handleRowReceiptFile = (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setReturnRows(prev => prev.map((row, i) => i === idx ? { ...row, receiptFile: reader.result as string } : row));
    };
    reader.readAsDataURL(file);
  };

  const addReturnRow = () => setReturnRows(prev => [...prev, emptyRow()]);
  const removeReturnRow = (idx: number) => setReturnRows(prev => prev.filter((_, i) => i !== idx));
  const updateReturnRow = (idx: number, patch: Partial<DraftReturnRow>) => {
    setReturnRows(prev => prev.map((row, i) => i === idx ? { ...row, ...patch } : row));
    setReturnValidationError('');
  };

  const returnRowsTotal = returnRows.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0);

  const returnedRequestTargetId = confirmedRequest?.id;

  const handleSubmitReturn = async () => {
    if (!returnedRequestTargetId) return;

    for (const row of returnRows) {
      const amt = parseFloat(row.amount);
      if (!amt || amt <= 0) {
        setReturnValidationError('Every channel row needs a valid amount greater than 0.');
        return;
      }
      if (row.channel === 'Other' && !row.channelOther.trim()) {
        setReturnValidationError('Please specify the deposit method detail for "Other" rows.');
        return;
      }
    }

    const entries: FloatReturnEntry[] = [];
    for (const row of returnRows) {
      let receiptPhotoId: string | undefined;
      if (row.receiptFile) {
        receiptPhotoId = await savePhoto(ownerId, row.receiptFile, undefined, 'receipt');
      }
      entries.push({
        id: `entry_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        channel: row.channel,
        channelOther: row.channel === 'Other' ? row.channelOther.trim() : undefined,
        amount: parseFloat(row.amount),
        receiptPhotoId,
      });
    }

    submitFloatReturn(returnedRequestTargetId, entries);
    setReturnRows([emptyRow()]);
    setReturnValidationError('');
    setMode(null);
    refresh();
  };

  const handleConfirm = (requestId: string) => {
    setActiveConfirmRequestId(requestId);
  };

  const handleFinalizeConfirm = (asReturn: boolean) => {
    if (!activeConfirmRequestId || !confirmManagerId) return;
    const manager = managers.find(m => m.id === confirmManagerId);
    if (!manager) return;
    if (asReturn) {
      completeFloatRequest(activeConfirmRequestId, manager.id, manager.name);
    } else {
      confirmFloatRequest(activeConfirmRequestId, manager.id, manager.name);
    }
    setActiveConfirmRequestId(null);
    setConfirmManagerId('');
    refresh();
  };

  const statusBadge = (r: FloatRequest) => {
    if (r.status === 'Completed') return <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">Completed</span>;
    if (r.status === 'Returned') {
      const mismatch = getTotalReturned(r) !== r.requestedAmount;
      return mismatch
        ? <span className="text-[10px] font-extrabold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">Amount Mismatch</span>
        : <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">Awaiting Final Confirm</span>;
    }
    if (r.status === 'Confirmed') return <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">Confirmed</span>;
    return <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">Pending</span>;
  };

  return (
    <div className="space-y-3">
      {!showPanel ? (
        <button
          type="button"
          onClick={() => setShowPanel(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-gray-border bg-white px-4 py-2.5 font-sans text-xs font-bold text-brand-primary hover:bg-brand-gray-hover transition-all cursor-pointer"
        >
          <Banknote className="h-4 w-4" />
          Float
        </button>
      ) : (
        <div className="rounded-2xl border border-brand-gray-border bg-brand-card p-5 shadow-ambient space-y-4">
          <div className="flex items-center justify-between border-b border-brand-gray-border pb-3">
            <h4 className="font-sans text-sm font-bold text-brand-text flex items-center gap-1.5">
              <Banknote className="h-4 w-4 text-brand-primary" /> Float Management
            </h4>
            {!embedded && (
              <button onClick={() => { setShowPanel(false); setMode(null); }} className="text-brand-text-variant hover:text-brand-text cursor-pointer">
                <X className="h-4.5 w-4.5" />
              </button>
            )}
          </div>

          {mode === null && (
            <div className="space-y-2">
              {confirmedRequest?.rejectedAt && (
                <div className="flex items-start gap-2 text-xs font-bold text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    Previous return was rejected on {new Date(confirmedRequest.rejectedAt).toLocaleDateString()}{confirmedRequest.rejectedByManagerName ? ` by ${confirmedRequest.rejectedByManagerName}` : ''} — please resubmit correct amount.
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                {!hasActiveRequest && (
                  <button onClick={() => setMode('request')} className="flex-1 rounded-xl bg-brand-primary text-white text-xs font-bold py-2.5 cursor-pointer hover:bg-brand-primary-light transition-all">
                    Request Float
                  </button>
                )}
                {confirmedRequest && (
                  <button onClick={() => setMode('return')} className="flex-1 rounded-xl bg-brand-primary text-white text-xs font-bold py-2.5 cursor-pointer hover:bg-brand-primary-light transition-all">
                    Return Float
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'request' && (
            <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <label className="text-xs font-bold text-brand-text-variant block">Requested Amount (TZS)</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 500000"
                value={amountInput}
                onChange={e => setAmountInput(e.target.value)}
                className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono focus:outline-none focus:border-brand-primary"
              />
              <div className="flex gap-2 pt-1">
                <button onClick={() => setMode(null)} className="flex-1 text-xs font-bold text-slate-600 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 transition-all cursor-pointer">
                  Cancel
                </button>
                <button onClick={handleSubmitRequest} className="flex-1 rounded-lg bg-brand-primary hover:bg-brand-primary-light text-white text-xs font-bold py-2 transition-all cursor-pointer">
                  Submit
                </button>
              </div>
            </div>
          )}

          {mode === 'return' && (
            <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              {confirmedRequest?.rejectedAt && (
                <div className="flex items-start gap-2 text-xs font-bold text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    Previous return was rejected on {new Date(confirmedRequest.rejectedAt).toLocaleDateString()}{confirmedRequest.rejectedByManagerName ? ` by ${confirmedRequest.rejectedByManagerName}` : ''} — please resubmit correct amount.
                  </div>
                </div>
              )}
              {returnRows.map((row, idx) => (
                <div key={idx} className="space-y-2 bg-white p-3 rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500">Channel {idx + 1}</span>
                    {returnRows.length > 1 && (
                      <button onClick={() => removeReturnRow(idx)} className="text-[11px] text-rose-600 font-bold cursor-pointer">Remove</button>
                    )}
                  </div>
                  <input
                    type="number" min="0" placeholder="Amount (TZS)"
                    value={row.amount}
                    onChange={e => updateReturnRow(idx, { amount: e.target.value })}
                    className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono focus:outline-none focus:border-brand-primary"
                  />
                  <select
                    value={row.channel}
                    onChange={e => updateReturnRow(idx, { channel: e.target.value as DraftReturnRow['channel'], channelOther: '' })}
                    className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 focus:outline-none focus:border-brand-primary font-bold"
                  >
                    <option value="CRDB">CRDB</option>
                    <option value="YAS">YAS</option>
                    <option value="NBC">NBC</option>
                    <option value="Other">Other</option>
                  </select>
                  {row.channel === 'Other' && (
                    <input
                      type="text" placeholder="e.g. M-Pesa agent, cash handover"
                      value={row.channelOther}
                      onChange={e => updateReturnRow(idx, { channelOther: e.target.value })}
                      className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 focus:outline-none focus:border-brand-primary font-medium"
                    />
                  )}
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-100 transition-all w-fit">
                    <Camera className="h-3.5 w-3.5 text-brand-primary" /> Upload Receipt
                    <input type="file" accept="image/*" onChange={e => handleRowReceiptFile(idx, e)} className="hidden" />
                  </label>
                  {row.receiptFile && <img src={row.receiptFile} alt="Receipt preview" className="h-16 rounded-lg border border-slate-200 object-cover" />}
                </div>
              ))}
              <button onClick={addReturnRow} className="text-xs font-bold text-brand-primary cursor-pointer">+ Add Another Channel</button>
              <div className="flex items-center justify-between text-xs font-bold pt-1 border-t border-slate-200">
                <span className="text-slate-600">Total across channels:</span>
                <span className={returnRowsTotal === confirmedRequest?.requestedAmount ? 'text-emerald-700' : 'text-slate-800'}>
                  TZS {returnRowsTotal.toLocaleString()}
                </span>
              </div>
              {returnValidationError && (
                <p className="text-xs text-rose-600 font-bold">{returnValidationError}</p>
              )}
              <div className="flex gap-2 pt-1">
                <button onClick={() => setMode(null)} className="flex-1 text-xs font-bold text-slate-600 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 transition-all cursor-pointer">
                  Cancel
                </button>
                <button onClick={handleSubmitReturn} className="flex-1 rounded-lg bg-brand-primary hover:bg-brand-primary-light text-white text-xs font-bold py-2 transition-all cursor-pointer">
                  Submit Return
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-brand-gray-border">
            {requests.length === 0 && <p className="text-xs text-brand-text-variant">No float activity yet.</p>}
            {requests.map(r => (
              <div key={r.id} className="text-xs bg-slate-50 rounded-xl p-3 space-y-2 border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-brand-text text-sm">TZS {r.requestedAmount.toLocaleString()}</span>
                  {statusBadge(r)}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                  {r.status !== 'Completed' && (
                    <span className="flex items-center gap-1 text-slate-500 font-bold">
                      <Clock className="h-3 w-3 text-amber-500" /> {getPendingDays(r)} day(s) pending
                    </span>
                  )}
                  <span className="text-slate-400">Requested: {new Date(r.requestedAt).toLocaleDateString()}</span>
                </div>

                {r.returnEntries && r.returnEntries.length > 0 && (
                  <div className="pt-1 border-t border-slate-200/80 space-y-2">
                    {r.returnEntries.map(entry => (
                      <div key={entry.id} className="space-y-1">
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="text-slate-600">TZS {entry.amount.toLocaleString()}</span>
                          <span className="font-bold text-brand-primary">
                            Via {entry.channel === 'Other' ? (entry.channelOther || 'Other') : entry.channel}
                          </span>
                        </div>
                        {entry.receiptPhotoId && receiptPreviews[entry.receiptPhotoId] && (
                          <img src={receiptPreviews[entry.receiptPhotoId]} alt="Receipt" className="h-20 rounded-lg border border-slate-300 object-cover shadow-xs" />
                        )}
                      </div>
                    ))}
                    <div className="flex items-center justify-between font-mono text-[11px] font-bold pt-1 border-t border-slate-200">
                      <span className="text-slate-700">Total Returned:</span>
                      <span>TZS {getTotalReturned(r).toLocaleString()}</span>
                    </div>
                  </div>
                )}

                {r.status === 'Returned' && getTotalReturned(r) !== r.requestedAmount && (
                  <div className="flex items-center gap-1 text-[11px] text-rose-600 font-bold bg-rose-50 p-2 rounded-lg border border-rose-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>Requested TZS {r.requestedAmount.toLocaleString()} ≠ Returned TZS {getTotalReturned(r).toLocaleString()}</span>
                  </div>
                )}

                {r.rejectedAt && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>Previous return was rejected on {new Date(r.rejectedAt).toLocaleDateString()}{r.rejectedByManagerName ? ` by ${r.rejectedByManagerName}` : ''} — please resubmit</span>
                  </div>
                )}

                {r.confirmedByManagerName && (
                  <p className="text-[11px] text-slate-500 font-medium">Confirmed by Manager: <strong className="text-slate-700">{r.confirmedByManagerName}</strong></p>
                )}

                {isAdmin && r.status === 'Pending' && (
                  activeConfirmRequestId === r.id ? (
                    <div className="flex items-center gap-1.5 mt-2 bg-white p-2 rounded-lg border border-slate-200">
                      <select
                        value={confirmManagerId}
                        onChange={e => setConfirmManagerId(e.target.value)}
                        className="text-[11px] rounded-lg border border-slate-300 px-2 py-1 flex-1 font-bold"
                      >
                        <option value="">Select Manager...</option>
                        {managers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                      <button
                        onClick={() => handleFinalizeConfirm(false)}
                        disabled={!confirmManagerId}
                        className="text-[11px] font-bold text-white bg-brand-primary disabled:opacity-40 px-3 py-1 rounded-lg cursor-pointer transition-all"
                      >
                        Confirm
                      </button>
                    </div>
                  ) : (
                    managers.length === 0 ? (
                      <p className="text-[11px] text-rose-600 font-bold bg-rose-50 p-2 rounded-lg border border-rose-200 mt-1">
                        No Manager registered — add one under People Management → Personnel first.
                      </p>
                    ) : (
                      <button
                        onClick={() => handleConfirm(r.id)}
                        className="mt-1 text-[11px] font-bold text-brand-primary bg-brand-primary/10 hover:bg-brand-primary/20 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                      >
                        Confirm Request
                      </button>
                    )
                  )
                )}

                {isAdmin && r.status === 'Returned' && getTotalReturned(r) === r.requestedAmount && (
                  activeConfirmRequestId === r.id ? (
                    <div className="flex items-center gap-1.5 mt-2 bg-white p-2 rounded-lg border border-slate-200">
                      <select
                        value={confirmManagerId}
                        onChange={e => setConfirmManagerId(e.target.value)}
                        className="text-[11px] rounded-lg border border-slate-300 px-2 py-1 flex-1 font-bold"
                      >
                        <option value="">Select Manager...</option>
                        {managers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                      <button
                        onClick={() => handleFinalizeConfirm(true)}
                        disabled={!confirmManagerId}
                        className="text-[11px] font-bold text-white bg-emerald-600 disabled:opacity-40 px-3 py-1 rounded-lg cursor-pointer transition-all"
                      >
                        Complete
                      </button>
                    </div>
                  ) : (
                    managers.length === 0 ? (
                      <p className="text-[11px] text-rose-600 font-bold bg-rose-50 p-2 rounded-lg border border-rose-200 mt-1">
                        No Manager registered — add one under People Management → Personnel first.
                      </p>
                    ) : (
                      <button
                        onClick={() => handleConfirm(r.id)}
                        className="mt-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Return & Complete
                      </button>
                    )
                  )
                )}

                {isAdmin && r.status === 'Returned' && getTotalReturned(r) !== r.requestedAmount && (
                  activeConfirmRequestId === r.id ? (
                    <div className="flex items-center gap-1.5 mt-2 bg-white p-2 rounded-lg border border-slate-200">
                      <select
                        value={confirmManagerId}
                        onChange={e => setConfirmManagerId(e.target.value)}
                        className="text-[11px] rounded-lg border border-slate-300 px-2 py-1 flex-1 font-bold"
                      >
                        <option value="">Select Manager...</option>
                        {managers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                      <button
                        onClick={() => {
                          if (!confirmManagerId) return;
                          const manager = managers.find(m => m.id === confirmManagerId);
                          if (manager) {
                            setConfirmRejectTarget({ request: r, managerId: manager.id, managerName: manager.name });
                          }
                        }}
                        disabled={!confirmManagerId}
                        className="text-[11px] font-bold text-white bg-rose-600 disabled:opacity-40 px-3 py-1 rounded-lg cursor-pointer transition-all"
                      >
                        Reject Return
                      </button>
                    </div>
                  ) : (
                    managers.length === 0 ? (
                      <button
                        onClick={() => {
                          setConfirmRejectTarget({ request: r, managerId: 'admin', managerName: 'System Admin' });
                        }}
                        className="mt-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg border border-rose-200 transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject & Request Resubmission
                      </button>
                    ) : (
                      <button
                        onClick={() => handleConfirm(r.id)}
                        className="mt-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg border border-rose-200 transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject & Request Resubmission
                      </button>
                    )
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reject Confirmation Modal */}
      {confirmRejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-brand-text">Reject This Return?</h3>
            <p className="text-sm text-brand-text-variant">
              This will clear the submitted return of TZS {getTotalReturned(confirmRejectTarget.request).toLocaleString()} and ask the owner to resubmit the correct amount. This cannot be undone.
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
                  rejectFloatReturn(
                    confirmRejectTarget.request.id,
                    confirmRejectTarget.managerId,
                    confirmRejectTarget.managerName
                  );
                  setConfirmRejectTarget(null);
                  setActiveConfirmRequestId(null);
                  setConfirmManagerId('');
                  refresh();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-xs text-white cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
