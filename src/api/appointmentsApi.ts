import { useAuth } from '@clerk/clerk-expo';
import { useState, useEffect, useCallback } from 'react';

// Define appointment interface
export interface Appointment {
  id: string;
  title: string;
  description?: string;
  date: string;
  time: string;
  duration: number;
  status: 'upcoming' | 'completed' | 'cancelled';
  customer_name: string;
  customer_phone: string;
  location?: string;
  created_at?: string;
  assigned_to?: string;
  is_assigned_to_me?: boolean;
}

// Base URL for your API
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';

// Function to get the auth token
const getAuthToken = async () => {
  const { getToken } = useAuth();
  return await getToken();
};

// Hook to fetch appointments
export const useAppointments = (showPast: boolean = false) => {
  const { getToken } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAppointments = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Get the session token from Clerk
      const token = await getToken();
      console.log("Auth token:", token ? "Found" : "Not found");
      
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      console.log("Making API request to:", `${API_BASE_URL}/mobile/appointments?show_past=${showPast}`);
      const response = await fetch(`${API_BASE_URL}/mobile/appointments?show_past=${showPast}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      console.log("Response status:", response.status);
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error("API Error Response:", errorData);
        throw new Error(errorData.detail || `Error fetching appointments: ${response.status}`);
      }
      
      const data = await response.json();
      console.log("Appointments data received:", data);
      setAppointments(data.appointments || []);
    } catch (err) {
      console.error('Error fetching appointments:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch appointments');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [showPast]);

  return { appointments, isLoading, error, refetch: fetchAppointments };
};

// Hook to fetch appointment details
export const useAppointmentDetails = (appointmentId: string) => {
  const { getToken } = useAuth();
  const [appointment, setAppointment] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAppointmentDetails = async () => {
    if (!appointmentId) return;
    
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      const response = await fetch(`${API_BASE_URL}/mobile/appointments/${appointmentId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Error fetching appointment details: ${response.status}`);
      }
      
      const data = await response.json();
      setAppointment(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch appointment details');
      console.error('Error fetching appointment details:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (appointmentId) {
      fetchAppointmentDetails();
    }
  }, [appointmentId]);

  return { 
    appointment, 
    isLoading, 
    error, 
    refetch: fetchAppointmentDetails 
  };
};

// Function to create a new appointment
export const createAppointment = async (appointmentData: Omit<Appointment, 'id'>) => {
  try {
    const token = await getAuthToken();
    
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    const response = await fetch(`${API_BASE_URL}/api/appointments`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(appointmentData),
    });
    
    if (!response.ok) {
      throw new Error(`Error creating appointment: ${response.status}`);
    }
    
    return await response.json();
  } catch (err) {
    console.error('Error creating appointment:', err);
    throw err;
  }
};

// Hook to update call/appointment status
export const useUpdateCallStatus = () => {
  const { getToken } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const updateStatus = useCallback(async (callId: string, status: string, reason?: string, price?: number) => {
    setIsLoading(true);
    setError(null);
    setIsSuccess(false);
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }

      // Use /calls/{call_id}/status endpoint as verified in the plan
      const response = await fetch(`${API_BASE_URL}/calls/${callId}/status`, { 
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status, reason, price_if_bought: price })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error("API Error Response on status update:", errorData);
        throw new Error(errorData.detail || `Failed to update status: ${response.statusText}`);
      }

      setIsSuccess(true);
      return await response.json();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update status';
      console.error('Error updating call status:', err);
      setError(errorMessage);
      throw err; // Re-throw for potential handling in the component
    } finally {
      setIsLoading(false);
    }
  }, [getToken]); // Added getToken to dependency array

  return { updateStatus, isLoading, error, isSuccess };
}; 