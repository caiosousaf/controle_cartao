import React, { useEffect, useState } from 'react';
import { RepeatIcon, Plus, FileDown } from 'lucide-react';
import { recurringService } from '../services/recurringService';
import { RecurringPurchase, ExpenseEstimate } from '../types/recurring';
import RecurringPurchaseItem from '../components/recurring/RecurringPurchaseItem';
import CreateRecurringModal from '../components/recurring/CreateRecurringModal';
import RegisterRecurringModal from '../components/recurring/RegisterRecurringModal';
import EstimateCard from '../components/recurring/EstimateCard';
import SalaryBalanceCard from '../components/recurring/SalaryBalanceCard';
import { useDataRefresh } from '../offline/useOffline';

const RecurringPurchasesPage: React.FC = () => {
  const [purchases, setPurchases] = useState<RecurringPurchase[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [totalPurchases, setTotalPurchases] = useState(0);
  const [page, setPage] = useState(1);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [estimates, setEstimates] = useState<ExpenseEstimate[]>([]);
  const [selectedMonths, setSelectedMonths] = useState(3);
  const pageSize = 1000;

  useEffect(() => {
    fetchPurchases();
    fetchEstimates(selectedMonths);
  }, [selectedMonths]);

  useDataRefresh(() => {
    fetchPurchases();
    fetchEstimates(selectedMonths);
  });

  const fetchPurchases = async (offset = 0) => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await recurringService.getRecurringPurchases(pageSize, offset);
      
      if (offset === 0) {
        setPurchases(response.dados || []);
        // Fetch total count if it's the first page
        fetchTotalRecurringPurchases();
      } else {
        setPurchases(prev => [...prev, ...(response.dados || [])]);
      }
      
      setHasMore(response.prox || false);
    } catch (err) {
      setError('Erro ao carregar compras recorrentes');
      console.error('Error fetching recurring purchases:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTotalRecurringPurchases = async () => {
    try {
      const response = await recurringService.getRecurringPurchases(1, 0, true);
      setTotalPurchases(response.total || 0);
    } catch (err) {
      console.error('Error fetching total recurring purchases count:', err);
    }
  };

  const fetchEstimates = async (meses: number) => {
    try {
      const response = await recurringService.getEstimate(meses);
      setEstimates(response.dados || []);
    } catch (err) {
      console.error('Error fetching estimates:', err);
    }
  };

  const loadMorePurchases = () => {
    if (hasMore && !isLoading) {
      const nextPage = page + 1;
      fetchPurchases((nextPage - 1) * pageSize);
      setPage(nextPage);
    }
  };

  const handlePurchaseCreated = () => {
    fetchPurchases(0);
    setPage(1);
    fetchEstimates(selectedMonths);
  };

  // Show error state
  if (error) {
    return (
      <div className="space-y-8">
        <div className="flex items-center space-x-4">
          <RepeatIcon className="h-8 w-8 text-blue-600 dark:text-blue-400" />
          <div>
            <h1 className="text-xl sm:text-3xl font-bold text-gray-900 dark:text-white">Compras Recorrentes</h1>
            <p className="mt-1 text-gray-600 dark:text-gray-400">Gerencie suas despesas mensais fixas</p>
          </div>
        </div>

        <div className="text-center p-6 bg-red-50 rounded-lg">
          <p className="text-red-600">{error}</p>
          <button
            onClick={() => fetchPurchases()}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  // Show loading state for initial load
  if (isLoading && purchases.length === 0) {
    return (
      <div className="space-y-8">
        <div className="flex items-center space-x-4">
          <RepeatIcon className="h-8 w-8 text-blue-600 dark:text-blue-400" />
          <div>
            <h1 className="text-xl sm:text-3xl font-bold text-gray-900 dark:text-white">Compras Recorrentes</h1>
            <p className="mt-1 text-gray-600 dark:text-gray-400">Gerencie suas despesas mensais fixas</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white">Lista de Compras Recorrentes</h2>
            <div className="flex items-center space-x-4">
              <div className="h-4 w-20 bg-gray-200 rounded animate-pulse"></div>
              <button
                disabled
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-gray-400 cursor-not-allowed"
              >
                <FileDown className="h-4 w-4 mr-2" />
                Registrar na Fatura
              </button>
              <button
                disabled
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-gray-400 cursor-not-allowed"
              >
                <Plus className="h-4 w-4 mr-2" />
                Nova Compra Recorrente
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {[...Array(3)].map((_, index) => (
              <div key={index} className="animate-pulse bg-white dark:bg-gray-800 rounded-lg shadow p-4">
                <div className="h-5 bg-gray-200 rounded w-1/4 mb-3"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-2"></div>
                <div className="flex justify-between">
                  <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                  <div className="h-4 bg-gray-200 rounded w-1/6"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center space-x-4">
        <RepeatIcon className="h-8 w-8 text-blue-600 dark:text-blue-400" />
        <div>
          <h1 className="text-xl sm:text-3xl font-bold text-gray-900 dark:text-white">Compras Recorrentes</h1>
          <p className="mt-1 text-gray-600 dark:text-gray-400">Gerencie suas despesas mensais fixas</p>
        </div>
      </div>

      <div className="flex items-center justify-end bg-white dark:bg-gray-800 p-4 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
        <div className="flex items-center space-x-3">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Análise para os próximos:</span>
          <select
            value={selectedMonths}
            onChange={(e) => setSelectedMonths(Number(e.target.value))}
            className="block w-32 pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          >
            <option value={3}>3 meses</option>
            <option value={6}>6 meses</option>
            <option value={9}>9 meses</option>
            <option value={12}>12 meses</option>
          </select>
        </div>
      </div>

      {/* Financial Analysis Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {estimates.length > 0 && <EstimateCard estimates={estimates} />}
        {estimates.length > 0 && <SalaryBalanceCard estimates={estimates} />}
      </div>

      {/* If no estimates, show only salary card in full width */}
      {estimates.length === 0 && (
        <SalaryBalanceCard estimates={[]} />
      )}
      
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white">Lista de Compras Recorrentes</h2>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {totalPurchases} {totalPurchases === 1 ? 'compra' : 'compras'} encontradas
            </p>
            <button
              onClick={() => setIsRegisterModalOpen(true)}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
            >
              <FileDown className="h-4 w-4 mr-2" />
              Registrar na Fatura
            </button>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <Plus className="h-4 w-4 mr-2" />
              Nova Compra Recorrente
            </button>
          </div>
        </div>

        {purchases.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center justify-center p-8 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
            <RepeatIcon className="h-16 w-16 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">Nenhuma compra recorrente encontrada</h3>
            <p className="mt-1 text-gray-500 dark:text-gray-400">Comece cadastrando sua primeira compra recorrente.</p>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <Plus className="h-4 w-4 mr-2" />
              Criar Primeira Compra Recorrente
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {purchases.map((purchase) => (
              <RecurringPurchaseItem 
                key={purchase.id} 
                purchase={purchase}
                onUpdate={() => {
                  fetchPurchases(0);
                  fetchEstimates(selectedMonths);
                }}
              />
            ))}
          </div>
        )}

        {hasMore && (
          <div className="mt-6 text-center">
            <button
              onClick={loadMorePurchases}
              disabled={isLoading}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {isLoading ? 'Carregando...' : 'Carregar mais'}
            </button>
          </div>
        )}
      </div>

      <CreateRecurringModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onPurchaseCreated={handlePurchaseCreated}
      />

      <RegisterRecurringModal
        isOpen={isRegisterModalOpen}
        onClose={() => setIsRegisterModalOpen(false)}
        onRegistered={handlePurchaseCreated}
      />
    </div>
  );
};

export default RecurringPurchasesPage;