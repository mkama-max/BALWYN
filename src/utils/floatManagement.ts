import { FloatRequest, FloatReturnEntry } from '../types';

const STORAGE_KEY = 'floatRequests';

export function getFloatRequests(): FloatRequest[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    return [];
  }
}

export function getFloatRequestsForOwner(ownerId: string): FloatRequest[] {
  return getFloatRequests()
    .filter(r => r.ownerId === ownerId)
    .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
}

function saveAll(requests: FloatRequest[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
}

export function createFloatRequest(ownerId: string, requestedAmount: number): FloatRequest {
  const newRequest: FloatRequest = {
    id: `float_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    ownerId,
    requestedAmount,
    requestedAt: new Date().toISOString(),
    status: 'Pending',
  };
  const all = getFloatRequests();
  saveAll([...all, newRequest]);
  return newRequest;
}

export function confirmFloatRequest(requestId: string, managerId: string, managerName: string): void {
  const all = getFloatRequests();
  const updated = all.map(r => r.id === requestId
    ? { ...r, status: 'Confirmed' as const, confirmedByManagerId: managerId, confirmedByManagerName: managerName }
    : r
  );
  saveAll(updated);
}

export function getTotalReturned(request: FloatRequest): number {
  return (request.returnEntries || []).reduce((sum, e) => sum + e.amount, 0);
}

export function submitFloatReturn(requestId: string, entries: FloatReturnEntry[]): void {
  const all = getFloatRequests();
  const updated = all.map(r => r.id === requestId
    ? { ...r, status: 'Returned' as const, returnEntries: entries, returnedAt: new Date().toISOString() }
    : r
  );
  saveAll(updated);
}

export function completeFloatRequest(requestId: string, managerId: string, managerName: string): void {
  const all = getFloatRequests();
  const target = all.find(r => r.id === requestId);
  if (!target || getTotalReturned(target) !== target.requestedAmount) return;
  const updated = all.map(r => r.id === requestId
    ? { ...r, status: 'Completed' as const, confirmedByManagerId: managerId, confirmedByManagerName: managerName }
    : r
  );
  saveAll(updated);
}

export function rejectFloatReturn(requestId: string, managerId: string, managerName: string): void {
  const all = getFloatRequests();
  const updated = all.map(r => {
    if (r.id === requestId && r.status === 'Returned') {
      return {
        ...r,
        status: 'Confirmed' as const,
        returnEntries: undefined,
        returnedAt: undefined,
        rejectedAt: new Date().toISOString(),
        rejectedByManagerId: managerId,
        rejectedByManagerName: managerName,
      };
    }
    return r;
  });
  saveAll(updated);
}

export function getPendingDays(request: FloatRequest): number {
  if (request.status === 'Completed') return 0;
  const start = new Date(request.requestedAt).getTime();
  const now = Date.now();
  return Math.max(0, Math.floor((now - start) / 86400000));
}

export function getStatusBadgeInfo(r: FloatRequest): {
  label: string;
  badgeClass: string;
} {
  if (r.status === 'Completed') {
    return {
      label: 'Completed',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (r.status === 'Returned') {
    const mismatch = getTotalReturned(r) !== r.requestedAmount;
    if (mismatch) {
      return {
        label: 'Amount Mismatch',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    }
    return {
      label: 'Awaiting Final Confirm',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  if (r.status === 'Confirmed') {
    return {
      label: 'Confirmed',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }
  return {
    label: 'Pending',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  };
}
