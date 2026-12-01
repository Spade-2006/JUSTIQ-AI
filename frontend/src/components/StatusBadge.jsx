import React from 'react';

const STATUS_MAP = {
  completed: { style: 'bg-[#747A62]/10 text-[#474c3b] border-[#747A62]/35', dot: 'bg-[#747A62]' },
  success: { style: 'bg-[#747A62]/10 text-[#474c3b] border-[#747A62]/35', dot: 'bg-[#747A62]' },
  processing: { style: 'bg-[#A48658]/12 text-[#685333] border-[#A48658]/35', dot: 'bg-[#A48658] animate-pulse' },
  pending: { style: 'bg-[#A48658]/12 text-[#685333] border-[#A48658]/35', dot: 'bg-[#A48658] animate-pulse' },
  failed: { style: 'bg-[#713F42]/10 text-[#713F42] border-[#713F42]/35', dot: 'bg-[#713F42]' },
  cancelled: { style: 'bg-[#713F42]/10 text-[#713F42] border-[#713F42]/35', dot: 'bg-[#713F42]' },
  upcoming: { style: 'bg-[#252A29]/8 text-[#252A29] border-[#252A29]/25', dot: 'bg-[#252A29]' },
  scheduled: { style: 'bg-[#252A29]/8 text-[#252A29] border-[#252A29]/25', dot: 'bg-[#252A29]' },
  active: { style: 'bg-[#252A29]/8 text-[#252A29] border-[#252A29]/25', dot: 'bg-[#252A29]' },
  adjourned: { style: 'bg-[#713F42]/12 text-[#713F42] border-[#713F42]/35', dot: 'bg-[#713F42]' },
  rescheduled: { style: 'bg-[#713F42]/12 text-[#713F42] border-[#713F42]/35', dot: 'bg-[#713F42]' },
};
const DEFAULT_STYLE = { style: 'bg-[#F4F2EC] text-[#252A29] border-[#DEDAD0]', dot: 'bg-[#747A62]' };

export function StatusBadge({ status }) {
  const { style, dot } = STATUS_MAP[(status || '').toLowerCase()] || DEFAULT_STYLE;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium border ${style} tracking-wide transition-colors`}>
      <span className={`w-1.5 h-1.5 mr-1.5 rounded-full ${dot}`}></span>
      {status}
    </span>
  );
}
