import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Geofence } from '../api/geofenceAPI';

// Storage key for active geofences
const GEOFENCE_STORAGE_KEY = 'trueview_active_geofences';

/**
 * Saves active geofences to AsyncStorage
 */
export const saveGeofences = async (geofences: Geofence[]): Promise<void> => {
  try {
    const jsonValue = JSON.stringify(geofences);
    await AsyncStorage.setItem(GEOFENCE_STORAGE_KEY, jsonValue);
    console.log('[GEOFENCE STORE] Saved', geofences.length, 'geofences to storage');
    console.log('[GEOFENCE STORE] Geofence call IDs:', geofences.map(g => g.call_id).join(', '));
  } catch (error) {
    console.error('[GEOFENCE STORE] Error saving geofences:', error);
  }
};

/**
 * Loads active geofences from AsyncStorage
 */
export const loadGeofences = async (): Promise<Geofence[]> => {
  try {
    const jsonValue = await AsyncStorage.getItem(GEOFENCE_STORAGE_KEY);
    if (jsonValue !== null) {
      const geofences = JSON.parse(jsonValue) as Geofence[];
      console.log('[GEOFENCE STORE] Loaded', geofences.length, 'geofences from storage');
      if (geofences.length > 0) {
        console.log('[GEOFENCE STORE] Geofence call IDs:', geofences.map(g => g.call_id).join(', '));
      }
      return geofences;
    }
    console.log('[GEOFENCE STORE] No geofences found in storage');
    return [];
  } catch (error) {
    console.error('[GEOFENCE STORE] Error loading geofences:', error);
    return [];
  }
};

/**
 * Adds a new geofence to storage, maintaining the 20 geofence limit
 */
export const addGeofence = async (geofence: Geofence): Promise<void> => {
  try {
    console.log('[GEOFENCE STORE] Adding new geofence for call ID:', geofence.call_id);
    console.log('[GEOFENCE STORE] Geofence details:', JSON.stringify(geofence, null, 2));
    
    const currentGeofences = await loadGeofences();
    
    // Check if geofence with this call ID already exists
    const existingIndex = currentGeofences.findIndex(g => g.call_id === geofence.call_id);
    if (existingIndex >= 0) {
      console.log('[GEOFENCE STORE] Geofence for call ID already exists, updating instead');
      currentGeofences[existingIndex] = geofence;
      await saveGeofences(currentGeofences);
      return;
    }
    
    // Add new geofence
    const updatedGeofences = [...currentGeofences, geofence];
    
    // Keep only the 20 most recent geofences
    const sortedGeofences = updatedGeofences
      .sort((a, b) => {
        const dateA = new Date(a.created_at).getTime();
        const dateB = new Date(b.created_at).getTime();
        return dateB - dateA; // Sort by newest first
      })
      .slice(0, 20);
    
    if (sortedGeofences.length < updatedGeofences.length) {
      const removedCount = updatedGeofences.length - sortedGeofences.length;
      console.log(`[GEOFENCE STORE] Removed ${removedCount} older geofences to maintain 20 limit`);
    }
    
    await saveGeofences(sortedGeofences);
    console.log('[GEOFENCE STORE] Added new geofence successfully');
  } catch (error) {
    console.error('[GEOFENCE STORE] Error adding geofence:', error);
  }
};

/**
 * Removes a geofence by call ID
 */
export const removeGeofenceByCallId = async (callId: string): Promise<void> => {
  try {
    console.log(`[GEOFENCE STORE] Attempting to remove geofence for call ID: ${callId}`);
    
    const currentGeofences = await loadGeofences();
    const initialCount = currentGeofences.length;
    
    const filteredGeofences = currentGeofences.filter(
      (geofence) => geofence.call_id !== callId
    );
    
    if (filteredGeofences.length < initialCount) {
      await saveGeofences(filteredGeofences);
      console.log(`[GEOFENCE STORE] Successfully removed geofence for call ID: ${callId}`);
      console.log(`[GEOFENCE STORE] Geofence count reduced from ${initialCount} to ${filteredGeofences.length}`);
    } else {
      console.log(`[GEOFENCE STORE] No geofence found with call ID: ${callId}`);
    }
  } catch (error) {
    console.error('[GEOFENCE STORE] Error removing geofence:', error);
  }
};

/**
 * Syncs local geofences with server geofences
 * Prioritizes server geofences but keeps additional local ones up to the 20 limit
 */
export const syncGeofences = async (serverGeofences: Geofence[]): Promise<Geofence[]> => {
  try {
    console.log('=================================================');
    console.log('[GEOFENCE STORE] Starting geofence sync operation');
    console.log(`[GEOFENCE STORE] Server provided ${serverGeofences.length} geofences`);
    
    if (serverGeofences.length > 0) {
      console.log('[GEOFENCE STORE] Server geofence call IDs:', 
        serverGeofences.map(g => g.call_id).join(', '));
    }
    
    const localGeofences = await loadGeofences();
    console.log(`[GEOFENCE STORE] Local storage has ${localGeofences.length} geofences`);
    
    // Find local geofences that aren't in the server list
    const serverCallIds = new Set(serverGeofences.map(g => g.call_id));
    const additionalLocalGeofences = localGeofences.filter(
      g => !serverCallIds.has(g.call_id)
    );
    
    console.log(`[GEOFENCE STORE] Found ${additionalLocalGeofences.length} additional local geofences`);
    if (additionalLocalGeofences.length > 0) {
      console.log('[GEOFENCE STORE] Additional local geofence call IDs:', 
        additionalLocalGeofences.map(g => g.call_id).join(', '));
    }
    
    // Combine server geofences with additional local ones
    const combinedGeofences = [...serverGeofences, ...additionalLocalGeofences];
    console.log(`[GEOFENCE STORE] Combined total: ${combinedGeofences.length} geofences`);
    
    // Sort by creation date (newest first) and limit to 20
    const sortedGeofences = combinedGeofences
      .sort((a, b) => {
        const dateA = new Date(a.created_at).getTime();
        const dateB = new Date(b.created_at).getTime();
        return dateB - dateA;
      })
      .slice(0, 20);
    
    if (sortedGeofences.length < combinedGeofences.length) {
      const removedCount = combinedGeofences.length - sortedGeofences.length;
      console.log(`[GEOFENCE STORE] Removed ${removedCount} older geofences to maintain 20 limit`);
    }
    
    // Save the updated list
    await saveGeofences(sortedGeofences);
    console.log(`[GEOFENCE STORE] Sync complete. Final count: ${sortedGeofences.length} geofences`);
    console.log('=================================================');
    
    return sortedGeofences;
  } catch (error) {
    console.error('[GEOFENCE STORE] Error syncing geofences:', error);
    return serverGeofences;
  }
};

/**
 * Hook to manage geofences in component state
 */
export const useGeofenceStore = () => {
  const [geofences, setGeofences] = useState<Geofence[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  // Load geofences on initial mount
  useEffect(() => {
    const loadInitialGeofences = async () => {
      setIsLoading(true);
      try {
        const loadedGeofences = await loadGeofences();
        setGeofences(loadedGeofences);
      } catch (error) {
        console.error('[GeofenceStore] Error in useGeofenceStore:', error);
      } finally {
        setIsLoading(false);
      }
    };
    
    loadInitialGeofences();
  }, []);
  
  /**
   * Updates local state and persists to storage
   */
  const updateGeofences = async (newGeofences: Geofence[]) => {
    setGeofences(newGeofences);
    await saveGeofences(newGeofences);
  };
  
  /**
   * Adds a geofence to the store
   */
  const addGeofenceToStore = async (geofence: Geofence) => {
    const updatedGeofences = [...geofences, geofence]
      .sort((a, b) => {
        const dateA = new Date(a.created_at).getTime();
        const dateB = new Date(b.created_at).getTime();
        return dateB - dateA;
      })
      .slice(0, 20);
    
    await updateGeofences(updatedGeofences);
    return updatedGeofences;
  };
  
  /**
   * Removes a geofence from the store by call ID
   */
  const removeGeofenceFromStore = async (callId: string) => {
    const updatedGeofences = geofences.filter(g => g.call_id !== callId);
    await updateGeofences(updatedGeofences);
    return updatedGeofences;
  };
  
  /**
   * Syncs with server geofences
   */
  const syncWithServer = async (serverGeofences: Geofence[]) => {
    const synced = await syncGeofences(serverGeofences);
    setGeofences(synced);
    return synced;
  };
  
  return {
    geofences,
    isLoading,
    addGeofence: addGeofenceToStore,
    removeGeofence: removeGeofenceFromStore,
    syncWithServer
  };
}; 