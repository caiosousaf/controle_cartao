import React, { createContext, useState, useContext, useRef, ReactNode } from 'react';
import { Invoice } from '../types/invoice';
import { invoiceService } from '../services/invoiceService';
import { useAuth } from './AuthContext';
import { useDataRefresh } from '../offline/useOffline';

interface InvoiceContextType {
  invoices: Invoice[];
  selectedInvoice: Invoice | null;
  isLoading: boolean;
  error: string | null;
  hasMore: boolean;
  totalInvoices: number;
  fetchInvoicesByCardId: (cardId: string, limit?: number, offset?: number, pago?: boolean) => Promise<void>;
  selectInvoice: (invoice: Invoice) => void;
  updateSelectedInvoice: (updatedInvoice: Invoice) => void;
  clearSelectedInvoice: () => void;
  clearInvoices: () => void;
  clearError: () => void;
}

const InvoiceContext = createContext<InvoiceContextType | undefined>(undefined);

export const InvoiceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [totalInvoices, setTotalInvoices] = useState(0);
  
  const { isAuthenticated } = useAuth();

  const fetchInvoicesByCardId = async (cardId: string, limit = 10, offset = 0, pago?: boolean) => {
    if (!isAuthenticated || !cardId) return;
    
    lastQuery.current = { cardId, limit: offset + limit, pago };
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await invoiceService.getInvoicesByCardId(cardId, limit, offset, false, pago);
      
      if (offset === 0) {
        setInvoices(response.dados || []);
        // Fetch total count if it's the first page
        fetchTotalInvoices(cardId, pago);
      } else {
        setInvoices(prev => [...prev, ...(response.dados || [])]);
      }
      
      setHasMore(response.prox || false);
    } catch (err) {
      setError('Erro ao carregar faturas');
      console.error(`Error fetching invoices for card ${cardId}:`, err);
    } finally {
      setIsLoading(false);
    }
  };

  const lastQuery = useRef<{ cardId: string; limit: number; pago?: boolean } | null>(null);

  useDataRefresh(async () => {
    try {
      if (lastQuery.current) {
        const { cardId, limit, pago } = lastQuery.current;
        const response = await invoiceService.getInvoicesByCardId(cardId, limit, 0, false, pago);
        setInvoices(response.dados);
        setHasMore(response.prox || false);
        setError(null);
        await fetchTotalInvoices(cardId, pago);
      }
      if (selectedInvoice?.id) {
        setSelectedInvoice(await invoiceService.getInvoice(selectedInvoice.id));
      }
    } catch (err) {
      console.error('Error refreshing invoices:', err);
    }
  });

  const fetchTotalInvoices = async (cardId: string, pago?: boolean) => {
    if (!isAuthenticated || !cardId) return;
    
    try {
      const response = await invoiceService.getInvoicesByCardId(cardId, 1, 0, true, pago);
      // Ensure we set the total, defaulting to 0 if not present
      const total = response.total !== undefined ? response.total : 0;
      setTotalInvoices(total);
    } catch (err) {
      console.error(`Error fetching total invoices count for card ${cardId}:`, err);
      // Reset total to 0 on error to prevent stale data
      setTotalInvoices(0);
    }
  };

  const selectInvoice = (invoice: Invoice) => {
    setSelectedInvoice(invoice);
  };

  const updateSelectedInvoice = (updatedInvoice: Invoice) => {
    setSelectedInvoice(updatedInvoice);
    // Also update in the invoices list if it exists
    setInvoices(prev => prev.map(invoice => 
      invoice.id === updatedInvoice.id ? updatedInvoice : invoice
    ));
  };

  const clearSelectedInvoice = () => {
    setSelectedInvoice(null);
  };

  const clearInvoices = () => {
    setInvoices([]);
    setSelectedInvoice(null);
    setTotalInvoices(0);
  };

  const clearError = () => setError(null);

  const value = {
    invoices,
    selectedInvoice,
    isLoading,
    error,
    hasMore,
    totalInvoices,
    fetchInvoicesByCardId,
    selectInvoice,
    updateSelectedInvoice,
    clearSelectedInvoice,
    clearInvoices,
    clearError
  };

  return <InvoiceContext.Provider value={value}>{children}</InvoiceContext.Provider>;
};

export const useInvoices = (): InvoiceContextType => {
  const context = useContext(InvoiceContext);
  if (context === undefined) {
    throw new Error('useInvoices must be used within an InvoiceProvider');
  }
  return context;
};