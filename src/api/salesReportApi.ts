import { useAuth } from '@clerk/clerk-expo';
import { useState } from 'react';

// Define interfaces
export interface SalesReportData {
  callId: string;
  bought: boolean;
  priceIfBought?: number;
  stillDeciding: boolean;
  reasonForDeciding?: string;
  reasonForLostSale?: string;
  notificationId?: string;
}

export interface SalesReportResponse {
  success: boolean;
  message: string;
  data?: any;
}

// Base URL for API
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';

/**
 * Submits a sales report for a completed appointment
 * 
 * @param token - Authentication token
 * @param data - Sales report data
 * @returns API response
 */
export const submitSalesReport = async (
  token: string,
  data: SalesReportData
): Promise<SalesReportResponse> => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    console.log('[SalesReportAPI] Submitting sales report for call ID:', data.callId);
    
    const url = new URL(`${API_BASE_URL}/mobile/sales-report/submit`);
    url.searchParams.append('call_id', data.callId);
    url.searchParams.append('bought', data.bought.toString());
    
    if (data.bought && data.priceIfBought) {
      url.searchParams.append('price_if_bought', data.priceIfBought.toString());
    }
    
    url.searchParams.append('still_deciding', data.stillDeciding.toString());
    
    if (data.stillDeciding && data.reasonForDeciding) {
      url.searchParams.append('reason_for_deciding', data.reasonForDeciding);
    }
    
    if (!data.bought && !data.stillDeciding && data.reasonForLostSale) {
      url.searchParams.append('reason_for_lost_sale', data.reasonForLostSale);
    }
    
    // Add notification ID if provided (to clear it)
    if (data.notificationId) {
      url.searchParams.append('notification_id', data.notificationId);
    }
    
    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    const responseText = await response.text();
    console.log('[SalesReportAPI] Raw response:', responseText);
    
    if (!response.ok) {
      let errorMessage = `Failed to submit sales report: ${response.status}`;
      try {
        const errorData = JSON.parse(responseText);
        if (typeof errorData === 'object') {
          errorMessage = errorData.detail || errorData.message || JSON.stringify(errorData);
        } else {
          errorMessage = responseText;
        }
      } catch (e) {
        errorMessage = responseText || response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }
    
    return JSON.parse(responseText);
  } catch (error) {
    console.error('[SalesReportAPI] Error submitting sales report:', error);
    throw error;
  }
};

/**
 * Hook to manage sales report functionality
 */
export const useSalesReports = () => {
  const { getToken } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const submitReport = async (data: SalesReportData): Promise<SalesReportResponse> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      
      const response = await submitSalesReport(token, data);
      return response;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error occurred');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };
  
  return {
    submitSalesReport: submitReport,
    isLoading,
    error
  };
}; 