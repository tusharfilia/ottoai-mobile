import { useAuth } from '@clerk/clerk-expo';
import { useState, useEffect } from 'react';
import { startOfMonth, endOfMonth, format } from 'date-fns';

// Define appointment interface (shared with appointmentsApi.ts)
export interface CalendarAppointment {
  id: string;
  title: string;
  description?: string;
  date: string;
  time: string;
  full_datetime?: string;
  duration: number;
  status: 'upcoming' | 'completed' | 'cancelled';
  customer_name: string;
  customer_phone: string;
  location?: string;
  created_at?: string;
  assigned_to?: string;
  assigned_to_id?: string;
  is_assigned_to_me?: boolean;
}

// Base URL for API
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';

/**
 * Hook to fetch calendar appointments for the selected month
 */
export const useCalendarAppointments = (selectedDate: Date, viewMode: string, isManager: boolean = false) => {
  const { getToken } = useAuth();
  const [appointments, setAppointments] = useState<CalendarAppointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calculate date range for the entire month (we always show month view)
  const getDateRange = () => {
    return {
      start: startOfMonth(selectedDate),
      end: endOfMonth(selectedDate)
    };
  };

  const fetchAppointments = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const token = await getToken();
      
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      const { start, end } = getDateRange();
      const startDateStr = format(start, 'yyyy-MM-dd');
      const endDateStr = format(end, 'yyyy-MM-dd');
      
      // Use company endpoint for managers, regular appointments endpoint for reps
      const endpoint = isManager 
        ? `${API_BASE_URL}/mobile/appointments/company?start_date=${startDateStr}&end_date=${endDateStr}`
        : `${API_BASE_URL}/mobile/appointments?start_date=${startDateStr}&end_date=${endDateStr}`;
      
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Error fetching calendar appointments: ${response.status}`);
      }
      
      const data = await response.json();
      setAppointments(data.appointments || []);
    } catch (err) {
      console.error('Error fetching calendar appointments:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch calendar appointments');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [selectedDate, isManager]);

  return { appointments, isLoading, error, refetch: fetchAppointments };
};

/**
 * Hook to fetch representatives for assignment (managers only)
 */
export const useAssignableReps = () => {
  const { getToken } = useAuth();
  const [representatives, setRepresentatives] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRepresentatives = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const token = await getToken();
      
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      const response = await fetch(`${API_BASE_URL}/sales-rep`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Error fetching representatives: ${response.status}`);
      }
      
      const data = await response.json();
      setRepresentatives(data.reps || []);
    } catch (err) {
      console.error('Error fetching representatives:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch representatives');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRepresentatives();
  }, []);

  return { representatives, isLoading, error, refetch: fetchRepresentatives };
}; 