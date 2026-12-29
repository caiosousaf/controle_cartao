import React from 'react';
import { TrendingUp } from 'lucide-react';
import { ExpenseEstimate } from '../../types/recurring';
import { formatMoney } from '../../utils/format';

interface EstimateCardProps {
  estimates: ExpenseEstimate[];
}

const EstimateCard: React.FC<EstimateCardProps> = ({ estimates }) => {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex items-center space-x-3 mb-6">
        <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
          <TrendingUp className="h-6 w-6 text-blue-600 dark:text-blue-400" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Previsão de Gastos</h2>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3">
        {estimates.map((estimate, index) => (
          <div
            key={index}
            className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4 border border-gray-200 dark:border-gray-600"
          >
            <p className="text-sm text-gray-600 dark:text-gray-400">{estimate.mes_ano}</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white mt-1">
              {formatMoney(estimate.valor)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default EstimateCard