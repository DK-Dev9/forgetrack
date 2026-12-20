import React from 'react';

export const formatCurrency = (val: string | number | undefined, currency = 'INR') => {
  const num = Number(val || 0);
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₹';
  return `${symbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  SENT: 'bg-blue-50 text-blue-700 border-blue-200',
  CONFIRMED: 'bg-blue-50 text-blue-700 border-blue-200',
  ISSUED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
  PARTIALLY_PAID: 'bg-amber-50 text-amber-700 border-amber-200',
  RECEIVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DISPATCHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const CommercialStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${cls}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
};

export const formatDateTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const RecordMetadata: React.FC<{
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}> = ({ createdBy, createdAt, updatedAt }) => (
  <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500 print:hidden">
    <span>
      Created on <span className="font-medium text-slate-700">{formatDateTime(createdAt)}</span>
      {createdBy ? (
        <>
          {' '}
          by <span className="font-medium text-slate-700">{createdBy}</span>
        </>
      ) : null}
    </span>
    {updatedAt && (
      <span>
        Last updated <span className="font-medium text-slate-700">{formatDateTime(updatedAt)}</span>
      </span>
    )}
  </div>
);
