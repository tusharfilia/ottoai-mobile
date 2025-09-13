import { useAuth } from '@clerk/clerk-expo';
import { useState } from 'react';

// Base URL for API
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';

// Geofence interface
export interface Geofence {
  latitude: number;
  longitude: number;
  radius: number;
  call_id: string;
  address?: string;
  created_at: string;
}

/**
 * Format a date to an ISO string that Python's fromisoformat can parse
 * Removes the 'Z' suffix and ensures proper format
 */
const formatDateForPython = (date: Date): string => {
  // Get ISO string but remove the 'Z' at the end
  const isoString = date.toISOString().replace('Z', '');
  // Return ISO string without the Z suffix
  return isoString;
};

/**
 * Logs a geofence entry or exit event
 */
export const logGeofenceEvent = async (
  token: string,
  eventData: {
    event_type: 'entry' | 'exit';
    call_id: string;
    rep_id: string;
    timestamp: string;
    battery_percentage: number;
    is_charging: boolean;
  }
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    // Format timestamp to be compatible with Python's fromisoformat
    const formattedEventData = {
      ...eventData,
      timestamp: formatDateForPython(new Date(eventData.timestamp))
    };
    
    console.log(`[GEOFENCE API] Logging ${formattedEventData.event_type.toUpperCase()} event to backend`);
    console.log(`[GEOFENCE API] Call ID: ${formattedEventData.call_id}, Rep ID: ${formattedEventData.rep_id}`);
    console.log(`[GEOFENCE API] Timestamp: ${formattedEventData.timestamp}`);
    console.log(`[GEOFENCE API] Battery: ${formattedEventData.battery_percentage}%, Charging: ${formattedEventData.is_charging}`);
    
    const url = `${API_BASE_URL}/mobile/location/geofence-event`;
    console.log(`[GEOFENCE API] Sending request to: ${url}`);
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(formattedEventData),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[GEOFENCE API] Error response (${response.status}):`, errorText);
      throw new Error(`Error logging geofence event: ${response.status}`);
    }
    
    const responseData = await response.json();
    console.log(`[GEOFENCE API] Success response for ${formattedEventData.event_type.toUpperCase()} event:`, responseData);
    return responseData;
  } catch (error) {
    console.error('[GEOFENCE API] Error logging geofence event:', error);
    throw error;
  }
};

/**
 * Logs a recording start or stop event
 */
export const logRecordingEvent = async (
  token: string,
  eventData: {
    event_type: 'start' | 'stop';
    call_id: string;
    rep_id: string;
    timestamp?: string;
    battery_percentage: number;
    is_charging: boolean;
  }
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    // Format timestamp to be compatible with Python's fromisoformat
    const formattedEventData = {
      ...eventData,
      timestamp: eventData.timestamp 
        ? formatDateForPython(new Date(eventData.timestamp))
        : formatDateForPython(new Date())
    };
    
    console.log('[GeofenceAPI] Logging recording event:', formattedEventData.event_type);
    
    const response = await fetch(`${API_BASE_URL}/mobile/location/recording-event`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(formattedEventData),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[GeofenceAPI] Error response:', errorText);
      throw new Error(`Error logging recording event: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('[GeofenceAPI] Error logging recording event:', error);
    throw error;
  }
};

/**
 * Gets active geofences for the authenticated user
 */
export const getActiveGeofences = async (token: string, rep_id: string) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    console.log('===============================================');
    console.log('[GEOFENCE API] Fetching active geofences from backend');
    console.log(`[GEOFENCE API] Rep ID: ${rep_id}`);
    
    // Create an array to store all geofences from both upcoming and past appointments
    const allGeofences: Geofence[] = [];
    
    // Fetch upcoming appointments
    console.log('[GEOFENCE API] Fetching upcoming appointments...');
    const upcomingUrl = `${API_BASE_URL}/mobile/appointments?show_past=false`;
    console.log(`[GEOFENCE API] Upcoming URL: ${upcomingUrl}`);
    
    const upcomingResponse = await fetch(upcomingUrl, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!upcomingResponse.ok) {
      const errorText = await upcomingResponse.text();
      console.error(`[GEOFENCE API] Error response from upcoming appointments (${upcomingResponse.status}):`, errorText);
      throw new Error(`Error fetching active geofences: ${upcomingResponse.status}`);
    }
    
    const upcomingData = await upcomingResponse.json();
    console.log(`[GEOFENCE API] Received ${upcomingData.appointments?.length || 0} upcoming appointments`);
    
    // Process upcoming appointments
    if (upcomingData.appointments && Array.isArray(upcomingData.appointments)) {
      let appointmentsWithGeofence = 0;
      let appointmentsWithLocation = 0;
      let appointmentsWithoutGeocoding = 0;
      
      for (const appointment of upcomingData.appointments) {
        if (appointment.location) {
          appointmentsWithLocation++;
          
          // Get geofence data from the backend if available (pre-geocoded)
          if (appointment.geofence) {
            appointmentsWithGeofence++;
            // Use the pre-geocoded coordinates from the backend
            allGeofences.push({
              latitude: appointment.geofence.latitude,
              longitude: appointment.geofence.longitude,
              radius: appointment.geofence.radius || 250,
              call_id: appointment.id,
              address: appointment.location,
              created_at: appointment.created_at || new Date().toISOString()
            });
            
            console.log(`[GEOFENCE API] Added geofence for appointment ID ${appointment.id}:`);
            console.log(`  - Address: ${appointment.location}`);
            console.log(`  - Coordinates: ${appointment.geofence.latitude}, ${appointment.geofence.longitude}`);
            console.log(`  - Radius: ${appointment.geofence.radius || 250} meters`);
          } else {
            // Fallback if geofence data isn't available yet
            appointmentsWithoutGeocoding++;
            console.warn(`[GEOFENCE API] No pre-geocoded data for appointment ${appointment.id} at location "${appointment.location}"`);
            allGeofences.push({
              latitude: 0, // Will need to be geocoded client-side
              longitude: 0, // Will need to be geocoded client-side
              radius: 250, // Default radius in meters
              call_id: appointment.id,
              address: appointment.location,
              created_at: appointment.created_at || new Date().toISOString()
            });
          }
        }
      }
      
      console.log(`[GEOFENCE API] Upcoming appointments summary:`);
      console.log(`  - Total: ${upcomingData.appointments.length}`);
      console.log(`  - With location: ${appointmentsWithLocation}`);
      console.log(`  - With geofence: ${appointmentsWithGeofence}`);
      console.log(`  - Needing geocoding: ${appointmentsWithoutGeocoding}`);
    }
    
    // Fetch past appointments
    console.log('[GEOFENCE API] Fetching past appointments...');
    const pastUrl = `${API_BASE_URL}/mobile/appointments?show_past=true`;
    console.log(`[GEOFENCE API] Past URL: ${pastUrl}`);
    
    const pastResponse = await fetch(pastUrl, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!pastResponse.ok) {
      const errorText = await pastResponse.text();
      console.error(`[GEOFENCE API] Error response from past appointments (${pastResponse.status}):`, errorText);
      // Don't throw here, just log and continue with what we have from upcoming
    } else {
      const pastData = await pastResponse.json();
      console.log(`[GEOFENCE API] Received ${pastData.appointments?.length || 0} past appointments`);
      
      // Process past appointments
      if (pastData.appointments && Array.isArray(pastData.appointments)) {
        let pastAppointmentsWithGeofence = 0;
        let duplicatesSkipped = 0;
        
        for (const appointment of pastData.appointments) {
          if (appointment.location) {
            // Only add to geofences if not a duplicate (check by call_id)
            if (!allGeofences.some(g => g.call_id === appointment.id)) {
              // Get geofence data from the backend if available (pre-geocoded)
              if (appointment.geofence) {
                pastAppointmentsWithGeofence++;
                // Use the pre-geocoded coordinates from the backend
                allGeofences.push({
                  latitude: appointment.geofence.latitude,
                  longitude: appointment.geofence.longitude,
                  radius: appointment.geofence.radius || 250,
                  call_id: appointment.id,
                  address: appointment.location,
                  created_at: appointment.created_at || new Date().toISOString()
                });
                
                console.log(`[GEOFENCE API] Added past geofence for appointment ID ${appointment.id}:`);
                console.log(`  - Address: ${appointment.location}`);
                console.log(`  - Coordinates: ${appointment.geofence.latitude}, ${appointment.geofence.longitude}`);
              } else {
                // Fallback if geofence data isn't available yet
                console.warn(`[GEOFENCE API] No pre-geocoded data for past appointment ${appointment.id}`);
                allGeofences.push({
                  latitude: 0, // Will need to be geocoded client-side
                  longitude: 0, // Will need to be geocoded client-side
                  radius: 250, // Default radius in meters
                  call_id: appointment.id,
                  address: appointment.location,
                  created_at: appointment.created_at || new Date().toISOString()
                });
              }
            } else {
              duplicatesSkipped++;
            }
          }
        }
        
        console.log(`[GEOFENCE API] Past appointments summary:`);
        console.log(`  - Total: ${pastData.appointments.length}`);
        console.log(`  - Added to geofences: ${pastAppointmentsWithGeofence}`);
        console.log(`  - Duplicates skipped: ${duplicatesSkipped}`);
      }
    }
    
    console.log(`[GEOFENCE API] Total geofences collected: ${allGeofences.length}`);
    console.log('===============================================');
    
    return allGeofences;
  } catch (error) {
    console.error('[GEOFENCE API] Error fetching active geofences:', error);
    throw error;
  }
};

/**
 * Hook to use geofence functionality
 */
export const useGeofence = () => {
  const { getToken, userId } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const logEntry = async (
    callId: string, 
    batteryPercentage: number, 
    isCharging: boolean
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token || !userId) {
        throw new Error('Not authenticated');
      }
      
      const result = await logGeofenceEvent(token, {
        event_type: 'entry',
        call_id: callId,
        rep_id: userId,
        timestamp: formatDateForPython(new Date()),
        battery_percentage: batteryPercentage,
        is_charging: isCharging
      });
      
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to log geofence entry';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };
  
  const logExit = async (
    callId: string, 
    batteryPercentage: number, 
    isCharging: boolean
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token || !userId) {
        throw new Error('Not authenticated');
      }
      
      const result = await logGeofenceEvent(token, {
        event_type: 'exit',
        call_id: callId,
        rep_id: userId,
        timestamp: formatDateForPython(new Date()),
        battery_percentage: batteryPercentage,
        is_charging: isCharging
      });
      
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to log geofence exit';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };
  
  const logRecordingStart = async (
    callId: string, 
    batteryPercentage: number, 
    isCharging: boolean
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token || !userId) {
        throw new Error('Not authenticated');
      }
      
      const result = await logRecordingEvent(token, {
        event_type: 'start',
        call_id: callId,
        rep_id: userId,
        battery_percentage: batteryPercentage,
        is_charging: isCharging
      });
      
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to log recording start';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };
  
  const logRecordingStop = async (
    callId: string, 
    batteryPercentage: number, 
    isCharging: boolean
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token || !userId) {
        throw new Error('Not authenticated');
      }
      
      const result = await logRecordingEvent(token, {
        event_type: 'stop',
        call_id: callId,
        rep_id: userId,
        battery_percentage: batteryPercentage,
        is_charging: isCharging
      });
      
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to log recording stop';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };
  
  const fetchActiveGeofences = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token || !userId) {
        throw new Error('Not authenticated');
      }
      
      return await getActiveGeofences(token, userId);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch active geofences';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };
  
  return { 
    logEntry, 
    logExit, 
    logRecordingStart, 
    logRecordingStop, 
    fetchActiveGeofences, 
    isLoading, 
    error 
  };
}; 