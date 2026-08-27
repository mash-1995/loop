import React from 'react';

const styles = {
  POS: 'bg-emerald-100 text-emerald-700',
  NEU: 'bg-gray-100 text-gray-600',
  NEG: 'bg-red-100 text-red-700',
  UNCLASSIFIED: 'bg-yellow-100 text-yellow-700',
  NEW: 'bg-blue-100 text-blue-700',
  REVIEWED: 'bg-purple-100 text-purple-700',
  ACTIONED: 'bg-emerald-100 text-emerald-700',
};

export default function Badge({ value }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${styles[value] || 'bg-gray-100 text-gray-600'}`}>
      {value}
    </span>
  );
}
