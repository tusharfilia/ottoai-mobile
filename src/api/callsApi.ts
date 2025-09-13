import { useAuth } from '@clerk/clerk-expo';
import { useState, useCallback } from 'react';
import { getMessages as twilioGetMessages } from './twilioApi';

/**
 * Hook to manage call-related API functionality
 */
export const useCall = () => {
  const { getToken } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const getMessages = useCallback(async (callId: string | number) => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      
      // Use the getMessages function from twilioApi
      const messages = await twilioGetMessages(token, Number(callId));
      return messages;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get messages';
      setError(errorMessage);
      console.error('Error getting messages:', err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [getToken]);
  
  return { getMessages, isLoading, error };
}; 