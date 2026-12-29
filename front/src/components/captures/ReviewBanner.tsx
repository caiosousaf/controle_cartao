import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Inbox } from 'lucide-react';
import { usePendingCaptures } from './usePendingCaptures';

/** Aviso na tela inicial quando há compras capturadas para conferir. */
const ReviewBanner: React.FC = () => {
  const { captures } = usePendingCaptures();
  if (!captures?.length) return null;

  return (
    <Link
      to="/review"
      className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-800 shadow-sm"
    >
      <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-900/30">
        <Inbox className="h-6 w-6 text-blue-600 dark:text-blue-400" />
      </span>
      <span className="flex-1 font-semibold text-gray-900 dark:text-white">
        {captures.length === 1 ? '1 compra para revisar' : `${captures.length} compras para revisar`}
      </span>
      <ChevronRight className="h-5 w-5 text-gray-400" />
    </Link>
  );
};

export default ReviewBanner;
