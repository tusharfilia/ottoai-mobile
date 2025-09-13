import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Geofence, logGeofenceEvent, logRecordingEvent, getActiveGeofences } from '../api/geofenceAPI';
import { getBatteryStatus } from './batteryService';
import { loadGeofences, syncGeofences } from '../stores/geofenceStore';
import { sendStartRecordingNotification } from './notifications/recordingNotification';
import * as Clerk from '@clerk/clerk-expo';

// Task name for geofencing background task
const GEOFENCING_TASK_NAME = 'GEOFENCING_BACKGROUND_TASK';

// Task name for background location tracking
const LOCATION_TRACKING_TASK_NAME = 'BACKGROUND_LOCATION_TRACKING';

// Storage key for tracking which geofences the user has entered
const ENTERED_GEOFENCES_STORAGE_KEY = 'trueview_entered_geofences';

// For mapping geofence call IDs to customer names (for notifications)
interface GeofenceMetadata {
  [callId: string]: {
    customerName: string;
    address: string;
  };
}

let geofenceMetadata: GeofenceMetadata = {};

/**
 * Get the set of geofences the user has entered
 */
const getEnteredGeofences = async (): Promise<Set<string>> => {
  try {
    const json = await AsyncStorage.getItem(ENTERED_GEOFENCES_STORAGE_KEY);
    if (json) {
      const callIds = JSON.parse(json) as string[];
      return new Set(callIds);
    }
    return new Set();
  } catch (error) {
    console.error('[GEOFENCE LOG] Error getting entered geofences:', error);
    return new Set();
  }
};

/**
 * Save the set of geofences the user has entered
 */
const saveEnteredGeofences = async (enteredGeofences: Set<string>): Promise<void> => {
  try {
    const callIds = Array.from(enteredGeofences);
    await AsyncStorage.setItem(ENTERED_GEOFENCES_STORAGE_KEY, JSON.stringify(callIds));
  } catch (error) {
    console.error('[GEOFENCE LOG] Error saving entered geofences:', error);
  }
};

/**
 * Record that a user has entered a geofence
 */
const recordGeofenceEntry = async (callId: string): Promise<void> => {
  try {
    const enteredGeofences = await getEnteredGeofences();
    enteredGeofences.add(callId);
    await saveEnteredGeofences(enteredGeofences);
    console.log(`[GEOFENCE LOG] Recorded entry for geofence ${callId}`);
  } catch (error) {
    console.error('[GEOFENCE LOG] Error recording geofence entry:', error);
  }
};

/**
 * Remove a geofence from the entered set after exiting
 */
const recordGeofenceExit = async (callId: string): Promise<void> => {
  try {
    const enteredGeofences = await getEnteredGeofences();
    enteredGeofences.delete(callId);
    await saveEnteredGeofences(enteredGeofences);
    console.log(`[GEOFENCE LOG] Recorded exit for geofence ${callId}`);
  } catch (error) {
    console.error('[GEOFENCE LOG] Error recording geofence exit:', error);
  }
};

/**
 * Check if the user has previously entered a geofence
 */
const hasEnteredGeofence = async (callId: string): Promise<boolean> => {
  try {
    const enteredGeofences = await getEnteredGeofences();
    return enteredGeofences.has(callId);
  } catch (error) {
    console.error('[GEOFENCE LOG] Error checking if geofence was entered:', error);
    return false;
  }
};

/**
 * Define the background geofencing task
 */
TaskManager.defineTask(GEOFENCING_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('[GEOFENCE LOG] Task error:', error);
    return;
  }
  
  if (!data) {
    console.error('[GEOFENCE LOG] Task received no data');
    return;
  }
  
  // Cast data to event data type
  const eventData = data as {
    eventType: Location.LocationGeofencingEventType;
    region: {
      identifier: string; // This will be the call ID
      state: Location.LocationGeofencingRegionState;
    };
  };
  
  try {
    // Get battery status and call ID (common for both entry and exit)
    const batteryStatus = await getBatteryStatus();
    const callId = eventData.region.identifier;
    
    console.log(`[GEOFENCE LOG] EVENT DETECTED: ${eventData.eventType === Location.LocationGeofencingEventType.Enter ? 'ENTRY' : 'EXIT'}`);
    console.log(`[GEOFENCE LOG] Call ID: ${callId}`);
    console.log(`[GEOFENCE LOG] Region state: ${eventData.region.state}`);
    console.log(`[GEOFENCE LOG] Battery: ${batteryStatus.batteryLevel}%, Charging: ${batteryStatus.isCharging}`);
    
    // Get auth info
    const token = await AsyncStorage.getItem('clerk-token');
    const userId = await AsyncStorage.getItem('userId');
    
    if (!token || !userId) {
      console.error('[GEOFENCE LOG] Missing authentication for geofence event');
      return;
    }
    
    // Handle entry event
    if (eventData.eventType === Location.LocationGeofencingEventType.Enter) {
      try {
        console.log(`[GEOFENCE LOG] Logging ENTRY event to backend for call ID: ${callId}`);
        
        // Record that the user has entered this geofence
        await recordGeofenceEntry(callId);
        
        // Log entry to backend
        await logGeofenceEvent(token, {
          event_type: 'entry',
          call_id: callId,
          rep_id: userId,
          timestamp: new Date().toISOString(),
          battery_percentage: batteryStatus.batteryLevel,
          is_charging: batteryStatus.isCharging
        });
        
        console.log(`[GEOFENCE LOG] Successfully logged ENTRY event to backend for call ID: ${callId}`);
        
        // Send notification to start recording
        if (geofenceMetadata[callId]) {
          const { customerName, address } = geofenceMetadata[callId];
          console.log(`[GEOFENCE LOG] Sending notification for customer: ${customerName}, Address: ${address}`);
          await sendStartRecordingNotification(callId, customerName, address);
        } else {
          // Fallback if we don't have the metadata
          console.log(`[GEOFENCE LOG] Sending notification with generic data (no metadata available)`);
          await sendStartRecordingNotification(callId, 'Customer', 'this location');
        }
      } catch (error) {
        console.error('[GEOFENCE LOG] Error handling geofence entry:', error);
      }
    }
    // Handle exit event
    else if (eventData.eventType === Location.LocationGeofencingEventType.Exit) {
      try {
        // Check if the user previously entered this geofence
        const hasEntered = await hasEnteredGeofence(callId);
        
        if (!hasEntered) {
          console.log(`[GEOFENCE LOG] Ignoring EXIT event for geofence ${callId} - user never entered this geofence`);
          return;
        }
        
        console.log(`[GEOFENCE LOG] Processing valid EXIT event for geofence ${callId} that user previously entered`);
        
        // Record the exit
        await recordGeofenceExit(callId);
        
        // Log exit to backend
        await logGeofenceEvent(token, {
          event_type: 'exit',
          call_id: callId,
          rep_id: userId,
          timestamp: new Date().toISOString(),
          battery_percentage: batteryStatus.batteryLevel,
          is_charging: batteryStatus.isCharging
        });
        
        console.log(`[GEOFENCE LOG] Successfully logged EXIT event to backend for call ID: ${callId}`);
        console.log(`[GEOFENCE LOG] Stopping recording for call ID: ${callId}`);
        
        // Automatically stop recording if still running
        await logRecordingEvent(token, {
          event_type: 'stop',
          call_id: callId,
          rep_id: userId,
          battery_percentage: batteryStatus.batteryLevel,
          is_charging: batteryStatus.isCharging
        });
      } catch (error) {
        console.error('[GEOFENCE LOG] Error handling geofence exit:', error);
      }
    }
  } catch (error) {
    console.error('[GEOFENCE LOG] Error in geofence task:', error);
  }
});

/**
 * Define the background location tracking task
 * This keeps the app aware of location even when not directly using geofences
 */
TaskManager.defineTask(LOCATION_TRACKING_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('[LocationService] Location tracking task error:', error);
    return;
  }
  
  if (!data) {
    console.error('[LocationService] Location tracking task received no data');
    return;
  }
  
  // Process location updates even in background
  const locations = (data as any).locations;
  const timestamp = new Date().toISOString();
  console.log(`[LocationService] Received ${locations?.length || 0} location updates in background at ${timestamp}`);
  
  // Process each location if available
  if (locations && locations.length > 0) {
    try {
      // Get the most recent location
      const currentLocation = locations[locations.length - 1];
      console.log(`[LocationService] Latest location: ${currentLocation.coords.latitude}, ${currentLocation.coords.longitude}, accuracy: ${currentLocation.coords.accuracy}m`);
      
      // Load stored geofences to check against
      const storedGeofences = await loadGeofences();
      if (storedGeofences.length > 0) {
        console.log(`[LocationService] Checking location against ${storedGeofences.length} geofences`);
        
        // Check each geofence
        for (const fence of storedGeofences) {
          // Calculate distance to geofence center
          const distance = calculateDistance(
            currentLocation.coords.latitude, 
            currentLocation.coords.longitude, 
            fence.latitude, 
            fence.longitude
          );
          
          const isInside = distance <= (fence.radius || 250);
          console.log(`[LocationService] Geofence ${fence.call_id}: distance=${distance.toFixed(2)}m, inside=${isInside}`);
          
          // Check if we've already recorded being inside this geofence
          const hasEntered = await hasEnteredGeofence(fence.call_id);
          
          // If we're inside and haven't recorded entry, simulate an entry event
          if (isInside && !hasEntered) {
            console.log(`[LocationService] Detected entry for geofence ${fence.call_id} via background tracking`);
            
            // Get tokens for API calls
            const token = await AsyncStorage.getItem('clerk-token');
            const userId = await AsyncStorage.getItem('userId');
            
            if (token && userId) {
              try {
                // Get battery status
                const batteryStatus = await getBatteryStatus();
                
                // Record entry
                await recordGeofenceEntry(fence.call_id);
                
                // Log entry to backend
                await logGeofenceEvent(token, {
                  event_type: 'entry',
                  call_id: fence.call_id,
                  rep_id: userId,
                  timestamp: new Date().toISOString(),
                  battery_percentage: batteryStatus.batteryLevel,
                  is_charging: batteryStatus.isCharging
                });
                
                // Send notification
                if (geofenceMetadata[fence.call_id]) {
                  const { customerName, address } = geofenceMetadata[fence.call_id];
                  await sendStartRecordingNotification(fence.call_id, customerName, address);
                } else {
                  await sendStartRecordingNotification(fence.call_id, 'Customer', 'this location');
                }
              } catch (error) {
                console.error(`[LocationService] Error processing geofence entry in background: ${error}`);
              }
            }
          }
          // If we're outside and have recorded entry, simulate an exit event
          else if (!isInside && hasEntered) {
            console.log(`[LocationService] Detected exit for geofence ${fence.call_id} via background tracking`);
            
            // Get tokens for API calls
            const token = await AsyncStorage.getItem('clerk-token');
            const userId = await AsyncStorage.getItem('userId');
            
            if (token && userId) {
              try {
                // Get battery status
                const batteryStatus = await getBatteryStatus();
                
                // Record exit
                await recordGeofenceExit(fence.call_id);
                
                // Log exit to backend
                await logGeofenceEvent(token, {
                  event_type: 'exit',
                  call_id: fence.call_id,
                  rep_id: userId,
                  timestamp: new Date().toISOString(),
                  battery_percentage: batteryStatus.batteryLevel,
                  is_charging: batteryStatus.isCharging
                });
                
                // Log stop recording event
                await logRecordingEvent(token, {
                  event_type: 'stop',
                  call_id: fence.call_id,
                  rep_id: userId,
                  battery_percentage: batteryStatus.batteryLevel,
                  is_charging: batteryStatus.isCharging
                });
              } catch (error) {
                console.error(`[LocationService] Error processing geofence exit in background: ${error}`);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('[LocationService] Error processing background location update:', error);
    }
  }
});

/**
 * Request location permissions required for geofencing
 * @returns True if all required permissions were granted
 */
export const requestLocationPermissions = async (): Promise<boolean> => {
  try {
    // First, check if background location is available in the current build
    if (Platform.OS === 'ios') {
      const isBackgroundAvailable = await Location.isBackgroundLocationAvailableAsync();
      console.log('[LocationService] Background location available:', isBackgroundAvailable);
      
      if (!isBackgroundAvailable) {
        console.error('[LocationService] Background location not available in this build');
        console.log('[LocationService] Make sure you are using a development build and not Expo Go');
        return false;
      }
    }

    // Step 1: Request foreground permission first
    console.log('[LocationService] Requesting foreground location permission');
    const foregroundPermission = await Location.requestForegroundPermissionsAsync();
    console.log('[LocationService] Foreground permission result:', foregroundPermission);
    
    if (!foregroundPermission.granted) {
      console.warn('[LocationService] Foreground location permission denied');
      return false;
    }
    
    console.log('[LocationService] Foreground location permission granted');
    
    // Step 2: Wait a moment before requesting background permission (iOS can be sensitive to timing)
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Step 3: Request background permission
    console.log('[LocationService] Requesting background location permission');
    const backgroundPermission = await Location.requestBackgroundPermissionsAsync();
    console.log('[LocationService] Background permission result:', backgroundPermission);
    
    if (!backgroundPermission.granted) {
      console.warn('[LocationService] Background location permission denied');
      // On iOS, the user may need to go to Settings to enable "Always" permission
      if (Platform.OS === 'ios') {
        console.log('[LocationService] iOS may require setting "Always" permission manually in Settings');
      }
      return false;
    }
    
    console.log('[LocationService] Background location permission granted');
    return true;
  } catch (error) {
    console.error('[LocationService] Error requesting location permissions:', error);
    return false;
  }
};

/**
 * Start geofencing
 * @param geofences Array of geofences to monitor
 * @param metadata Customer metadata for notifications
 * @returns True if successful
 */
export const startGeofencing = async (
  geofences: Geofence[],
  metadata: GeofenceMetadata = {}
): Promise<boolean> => {
  try {
    console.log('===============================================');
    console.log('[GEOFENCE LOG] Starting geofencing service');
    console.log('===============================================');
    
    // Display geofences being added
    console.log(`[GEOFENCE LOG] Received ${geofences.length} geofences to monitor:`);
    geofences.forEach((fence, index) => {
      console.log(`[GEOFENCE LOG] Geofence #${index + 1}:`);
      console.log(`  Call ID: ${fence.call_id}`);
      console.log(`  Coordinates: ${fence.latitude}, ${fence.longitude}`);
      console.log(`  Radius: ${fence.radius || 250} meters`);
      console.log(`  Address: ${fence.address || 'N/A'}`);
      
      // Log customer metadata if available
      if (metadata[fence.call_id]) {
        console.log(`  Customer: ${metadata[fence.call_id].customerName}`);
        console.log(`  Address from metadata: ${metadata[fence.call_id].address}`);
      } else {
        console.log(`  No customer metadata available for this geofence`);
      }
    });
    
    // Store metadata for use in notifications
    geofenceMetadata = metadata;
    
    // Check if task is already registered
    const isTaskRegistered = await TaskManager.isTaskRegisteredAsync(GEOFENCING_TASK_NAME);
    console.log('[GEOFENCE LOG] Geofencing task registered:', isTaskRegistered);
    
    // Check if we're on iOS and verify background location is available
    let isBackgroundAvailable = true;
    if (Platform.OS === 'ios') {
      // Verify background location is available in this build
      try {
        isBackgroundAvailable = await Location.isBackgroundLocationAvailableAsync();
        console.log('[LocationService] iOS background location available:', isBackgroundAvailable);
        
        if (!isBackgroundAvailable) {
          console.error('[LocationService] Error: Background location not available on iOS');
          console.log('[LocationService] This app must be run as a development build, not in Expo Go');
          return false;
        }
      } catch (error) {
        console.error('[LocationService] Error checking iOS background location availability:', error);
        return false;
      }
    }
    
    // Request permissions with proper error handling
    try {
      const hasPermissions = await requestLocationPermissions();
      if (!hasPermissions) {
        console.warn('[LocationService] Cannot start geofencing without location permissions');
        return false;
      }
    } catch (permError) {
      console.error('[LocationService] Error requesting location permissions:', permError);
      return false;
    }
    
    // Ensure valid geofences with coordinates
    const validGeofences = geofences.filter(fence => 
      fence.latitude && fence.longitude && fence.call_id
    );
    
    if (validGeofences.length === 0) {
      console.warn('[GEOFENCE LOG] No valid geofences provided');
      return false;
    }
    
    console.log(`[GEOFENCE LOG] ${validGeofences.length} valid geofences found out of ${geofences.length} total`);
    if (validGeofences.length < geofences.length) {
      console.warn('[GEOFENCE LOG] Some geofences were invalid and filtered out');
      const invalidGeofences = geofences.filter(fence => 
        !(fence.latitude && fence.longitude && fence.call_id)
      );
      console.warn('[GEOFENCE LOG] Invalid geofences:', JSON.stringify(invalidGeofences, null, 2));
    }
    
    // Transform geofences into Location.js format
    const locationGeofences = validGeofences.map(fence => ({
      identifier: String(fence.call_id),
      latitude: fence.latitude,
      longitude: fence.longitude,
      radius: fence.radius || 250, // Default to 250 meters if not specified
      notifyOnEnter: true,
      notifyOnExit: true
    }));
    
    console.log(`[LocationService] Starting geofencing with ${locationGeofences.length} regions`);
    
    // Stop any existing geofencing first with proper error handling
    try {
      const hasStartedGeofencing = await Location.hasStartedGeofencingAsync(GEOFENCING_TASK_NAME);
      if (hasStartedGeofencing) {
        console.log('[LocationService] Stopping existing geofencing before starting new session');
        await Location.stopGeofencingAsync(GEOFENCING_TASK_NAME);
        
        // Verify geofencing was stopped
        const isStillRunning = await Location.hasStartedGeofencingAsync(GEOFENCING_TASK_NAME);
        if (isStillRunning) {
          console.warn('[LocationService] Failed to stop existing geofencing task');
          // Try once more with a delay
          await new Promise(resolve => setTimeout(resolve, 1000));
          await Location.stopGeofencingAsync(GEOFENCING_TASK_NAME);
        }
      }
    } catch (error) {
      console.warn('[LocationService] Error checking/stopping existing geofencing:', error);
      // Continue anyway, as we'll try to restart the geofencing
    }
    
    // Add small delay before starting new geofencing
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Start geofencing with robust error handling
    let geofencingStarted = false;
    try {
      // On iOS, we'll attempt multiple times if needed
      const maxAttempts = Platform.OS === 'ios' ? 3 : 1;
      let attempts = 0;
      
      while (!geofencingStarted && attempts < maxAttempts) {
        attempts++;
        try {
          await Location.startGeofencingAsync(GEOFENCING_TASK_NAME, locationGeofences);
          console.log(`[LocationService] Successfully started geofencing (attempt ${attempts})`);
          
          // Verify geofencing was actually started
          const isRunning = await Location.hasStartedGeofencingAsync(GEOFENCING_TASK_NAME);
          if (isRunning) {
            geofencingStarted = true;
          } else {
            console.warn(`[LocationService] Geofencing failed to start after attempt ${attempts}`);
            if (attempts < maxAttempts) {
              console.log('[LocationService] Waiting before retrying...');
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }
        } catch (attemptError) {
          console.error(`[LocationService] Error on geofencing attempt ${attempts}:`, attemptError);
          if (attempts < maxAttempts) {
            console.log('[LocationService] Waiting before retrying...');
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }
      }
      
      if (!geofencingStarted) {
        console.error('[LocationService] All attempts to start geofencing failed');
        return false;
      }
    } catch (geofencingError) {
      console.error('[LocationService] Error starting geofencing:', geofencingError);
      return false;
    }
    
    // Also start background location tracking for better reliability, especially on iOS
    try {
      // Check if tracking is already started
      const hasStartedLocationUpdates = await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      if (hasStartedLocationUpdates) {
        console.log('[LocationService] Stopping existing location tracking before starting new session');
        await Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      }
      
      // Configure background tracking options based on platform
      const trackingOptions = {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: Platform.OS === 'ios' ? 180000 : 60000, // 3 min for iOS, 1 min for Android
        distanceInterval: 50, // Trigger updates when the device moves 50 meters
        foregroundService: Platform.OS === 'android' ? {
          notificationTitle: "Location Tracking",
          notificationBody: "Tracking your location for appointment detection",
          notificationColor: "#0066CC"
        } : undefined,
        // These settings help keep the tracking alive
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.Other,
        showsBackgroundLocationIndicator: true,
        // Use deferred updates for iOS to be more battery friendly
        deferredUpdatesInterval: Platform.OS === 'ios' ? 300000 : undefined, // 5 minutes
        deferredUpdatesDistance: Platform.OS === 'ios' ? 250 : undefined, // 250 meters
      };
      
      await Location.startLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME, trackingOptions);
      console.log('[LocationService] Background location tracking started');
      
      // Verify tracking was actually started
      const isTrackingRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      if (!isTrackingRunning) {
        console.warn('[LocationService] Background location tracking failed to start properly');
        return false;
      }
    } catch (trackingError) {
      console.error('[LocationService] Error starting background location tracking:', trackingError);
      // Continue anyway since geofencing is working
    }
    
    // Add another location subscription as a fallback
    // This will ping more frequently when app is in foreground
    try {
      console.log('[LocationService] Setting up foreground location subscription as fallback');
      const foregroundSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 30000, // 30 seconds is typical for foreground
          distanceInterval: 25, // More sensitive in foreground: 25 meters
        },
        (location) => {
          console.log(`[LocationService] Foreground update: ${location.coords.latitude}, ${location.coords.longitude}`);
          // Process location through our manual geofence check
          (async () => {
            try {
              // Load stored geofences
              const storedGeofences = await loadGeofences();
              if (storedGeofences.length > 0) {
                // Check each geofence
                for (const fence of storedGeofences) {
                  const distance = calculateDistance(
                    location.coords.latitude,
                    location.coords.longitude,
                    fence.latitude,
                    fence.longitude
                  );
                  
                  const isInside = distance <= (fence.radius || 250);
                  console.log(`[LocationService] Foreground check - Geofence ${fence.call_id}: distance=${distance.toFixed(2)}m, inside=${isInside}`);
                  
                  // Check if we've already recorded being inside this geofence
                  const hasEntered = await hasEnteredGeofence(fence.call_id);
                  
                  // If we're inside and haven't recorded entry, simulate an entry event
                  if (isInside && !hasEntered) {
                    console.log(`[LocationService] Detected entry for geofence ${fence.call_id} via foreground tracking`);
                    
                    // Get tokens for API calls
                    const token = await AsyncStorage.getItem('clerk-token');
                    const userId = await AsyncStorage.getItem('userId');
                    
                    if (token && userId) {
                      try {
                        // Get battery status
                        const batteryStatus = await getBatteryStatus();
                        
                        // Record entry
                        await recordGeofenceEntry(fence.call_id);
                        
                        // Log entry to backend
                        await logGeofenceEvent(token, {
                          event_type: 'entry',
                          call_id: fence.call_id,
                          rep_id: userId,
                          timestamp: new Date().toISOString(),
                          battery_percentage: batteryStatus.batteryLevel,
                          is_charging: batteryStatus.isCharging
                        });
                        
                        // Send notification
                        if (geofenceMetadata[fence.call_id]) {
                          const { customerName, address } = geofenceMetadata[fence.call_id];
                          await sendStartRecordingNotification(fence.call_id, customerName, address);
                        } else {
                          await sendStartRecordingNotification(fence.call_id, 'Customer', 'this location');
                        }
                      } catch (error) {
                        console.error(`[LocationService] Error processing geofence entry in foreground: ${error}`);
                      }
                    }
                  }
                  // If we're outside and have recorded entry, simulate an exit event
                  else if (!isInside && hasEntered) {
                    console.log(`[LocationService] Detected exit for geofence ${fence.call_id} via foreground tracking`);
                    
                    // Get tokens for API calls
                    const token = await AsyncStorage.getItem('clerk-token');
                    const userId = await AsyncStorage.getItem('userId');
                    
                    if (token && userId) {
                      try {
                        // Get battery status
                        const batteryStatus = await getBatteryStatus();
                        
                        // Record exit
                        await recordGeofenceExit(fence.call_id);
                        
                        // Log exit to backend
                        await logGeofenceEvent(token, {
                          event_type: 'exit',
                          call_id: fence.call_id,
                          rep_id: userId,
                          timestamp: new Date().toISOString(),
                          battery_percentage: batteryStatus.batteryLevel,
                          is_charging: batteryStatus.isCharging
                        });
                        
                        // Log stop recording event
                        await logRecordingEvent(token, {
                          event_type: 'stop',
                          call_id: fence.call_id,
                          rep_id: userId,
                          battery_percentage: batteryStatus.batteryLevel,
                          is_charging: batteryStatus.isCharging
                        });
                      } catch (error) {
                        console.error(`[LocationService] Error processing geofence exit in foreground: ${error}`);
                      }
                    }
                  }
                }
              }
            } catch (error) {
              console.error('[LocationService] Error in foreground location processing:', error);
            }
          })();
        }
      );
      
      // Store the subscription for later removal
      // Note: In a production app, you'd need to clean this up when appropriate
      // For now, we'll let it run continuously
      console.log('[LocationService] Foreground fallback tracking established');
    } catch (error) {
      console.error('[LocationService] Error setting up foreground fallback tracking:', error);
      // Don't fail the whole initialization for this
    }
    
    return geofencingStarted;
  } catch (error) {
    console.error('[GEOFENCE LOG] Error starting geofencing:', error);
    return false;
  }
};

/**
 * Stop geofencing
 */
export const stopGeofencing = async (): Promise<void> => {
  try {
    // Check if geofencing task is registered before trying to stop it
    const isGeofencingTaskRegistered = await TaskManager.isTaskRegisteredAsync(GEOFENCING_TASK_NAME);
    if (isGeofencingTaskRegistered) {
      console.log('[LocationService] Stopping geofencing');
      await Location.stopGeofencingAsync(GEOFENCING_TASK_NAME);
      console.log('[LocationService] Geofencing stopped successfully');
    } else {
      console.log('[LocationService] No geofencing task registered to stop');
    }
    
    // Check if location tracking task is registered before trying to stop it
    const isLocationTrackingTaskRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TRACKING_TASK_NAME);
    if (isLocationTrackingTaskRegistered) {
      console.log('[LocationService] Stopping background location tracking');
      await Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      console.log('[LocationService] Background location tracking stopped successfully');
    } else {
      console.log('[LocationService] No location tracking task registered to stop');
    }
  } catch (error) {
    console.error('[LocationService] Error stopping geofencing:', error);
  }
};

/**
 * Update geofences
 * @param geofences New geofences to monitor
 * @param metadata Customer metadata for notifications
 * @returns True if successful
 */
export const updateGeofences = async (
  geofences: Geofence[],
  metadata: GeofenceMetadata = {}
): Promise<boolean> => {
  try {
    // First stop existing geofencing
    await stopGeofencing();
    
    // Then start with new geofences
    return await startGeofencing(geofences, metadata);
  } catch (error) {
    console.error('[LocationService] Error updating geofences:', error);
    return false;
  }
};

/**
 * Get metadata for a specific call
 * @param callId Call ID to get metadata for
 * @returns Metadata object or undefined if not found
 */
export const getGeofenceMetadata = (callId: string) => {
  return geofenceMetadata[callId];
};

/**
 * Geocode an address to coordinates
 * @param address Address to geocode
 * @returns Coordinates (latitude, longitude) or null if geocoding failed
 */
export const geocodeAddress = async (address: string): Promise<{latitude: number, longitude: number} | null> => {
  try {
    console.log('[LocationService] Geocoding address:', address);
    const results = await Location.geocodeAsync(address);
    
    if (results && results.length > 0) {
      const { latitude, longitude } = results[0];
      console.log('[LocationService] Successfully geocoded address:', { latitude, longitude });
      return { latitude, longitude };
    } else {
      console.warn('[LocationService] No geocoding results for address:', address);
      return null;
    }
  } catch (error) {
    console.error('[LocationService] Error geocoding address:', error);
    return null;
  }
};

/**
 * Sync geofences from server and restart tracking
 */
export const syncAndRestartGeofencing = async () => {
  try {
    console.log('===============================================');
    console.log('[GEOFENCE LOG] Starting geofence sync and restart');
    console.log('===============================================');
    
    // Get the auth token
    let token;
    try {
      token = await AsyncStorage.getItem('clerk-token');
      if (!token) {
        console.warn('[LocationService] No auth token found in storage');
      }
    } catch (tokenError) {
      console.warn('[LocationService] Could not get auth token:', tokenError);
    }
    
    // Get the user ID
    let userId;
    try {
      userId = await AsyncStorage.getItem('userId');
      if (!userId) {
        console.warn('[LocationService] No userId found in storage');
      }
    } catch (userIdError) {
      console.warn('[LocationService] Could not get userId:', userIdError);
    }
    
    // If we have both token and userId, try to get geofences from server
    if (token && userId) {
      try {
        console.log('[LocationService] Fetching geofences from server with auth');
        // Get geofences directly
        const appointmentGeofences = await getActiveGeofences(token, userId);
        
        console.log(`[LocationService] Received ${appointmentGeofences.length} geofences from API`);
        
        if (appointmentGeofences.length === 0) {
          console.warn('[LocationService] No geofences received from API');
          // Try to fall back to local geofences
          const localGeofences = await loadGeofences();
          if (localGeofences && localGeofences.length > 0) {
            console.log(`[LocationService] Using ${localGeofences.length} locally stored geofences`);
            await updateGeofences(localGeofences);
            return localGeofences;
          } else {
            console.warn('[LocationService] No local geofences available');
            // Don't throw - just return empty array
            return [];
          }
        }
        
        // Process geofences - geocode addresses to coordinates
        const processedGeofences: Geofence[] = [];
        
        for (const geofence of appointmentGeofences) {
          // Skip geofences without addresses
          if (!geofence.address) {
            console.warn(`[LocationService] Skipping geofence without address: ${geofence.call_id}`);
            continue;
          }
          
          // If the geofence already has valid coordinates, use them
          if (geofence.latitude !== 0 && geofence.longitude !== 0) {
            console.log(`[LocationService] Using existing coordinates for geofence: ${geofence.call_id}`);
            processedGeofences.push(geofence);
            continue;
          }
          
          // Geocode the address to get coordinates
          console.log(`[LocationService] Geocoding address for geofence: ${geofence.call_id}`);
          const coordinates = await geocodeAddress(geofence.address);
          if (coordinates) {
            // Add coordinates to the geofence
            processedGeofences.push({
              ...geofence,
              latitude: coordinates.latitude,
              longitude: coordinates.longitude
            });
            console.log(`[LocationService] Successfully geocoded address for geofence: ${geofence.call_id}`);
          } else {
            console.warn(`[LocationService] Could not geocode address for geofence: ${geofence.call_id}`);
          }
        }
        
        // If we have processed geofences, sync them and update tracking
        if (processedGeofences.length > 0) {
          console.log(`[LocationService] Processed ${processedGeofences.length} geofences with coordinates`);
          
          // Sync with local storage
          const synced = await syncGeofences(processedGeofences);
          console.log(`[LocationService] Synced ${synced.length} geofences with local storage`);
          
          // Generate metadata from geofences
          const metadata: GeofenceMetadata = {};
          for (const fence of processedGeofences) {
            if (fence.call_id) {
              metadata[fence.call_id] = {
                customerName: fence.address?.split(',')[0] || 'Customer', // Use first part of address as name (fallback)
                address: fence.address || 'Unknown location'
              };
            }
          }
          
          // Start geofencing with processed geofences
          await updateGeofences(processedGeofences, metadata);
        }
        
        return processedGeofences;
      } catch (apiError) {
        console.error('[LocationService] Error fetching or processing geofences:', apiError);
        
        // Fallback to local geofences
        try {
          console.log('[LocationService] Falling back to local geofences');
          const localGeofences = await loadGeofences();
          if (localGeofences && localGeofences.length > 0) {
            console.log(`[LocationService] Using ${localGeofences.length} locally stored geofences`);
            await updateGeofences(localGeofences);
            return localGeofences;
          } else {
            console.warn('[LocationService] No local geofences available');
            return [];
          }
        } catch (localError) {
          console.error('[LocationService] Error loading local geofences:', localError);
          return [];
        }
      }
    } else {
      console.warn('[LocationService] Missing authentication for geofence sync');
      
      // Try local geofences if auth is missing
      try {
        const localGeofences = await loadGeofences();
        if (localGeofences && localGeofences.length > 0) {
          console.log(`[LocationService] Using ${localGeofences.length} locally stored geofences without auth`);
          await updateGeofences(localGeofences);
          return localGeofences;
        } else {
          console.warn('[LocationService] No local geofences available');
          return [];
        }
      } catch (localError) {
        console.error('[LocationService] Error loading local geofences:', localError);
        return [];
      }
    }
  } catch (error) {
    console.error('[GEOFENCE LOG] Error syncing geofences:', error);
    return [];
  }
};

/**
 * Initialize location tracking and geofencing
 * This function should be called once during app setup
 */
export const initializeLocationTracking = async (): Promise<boolean> => {
  try {
    console.log('[LocationService] Initializing location tracking and geofencing');
    
    // First verify we have the necessary permissions
    const hasPermissions = await requestLocationPermissions();
    if (!hasPermissions) {
      console.warn('[LocationService] Cannot initialize location tracking without permissions');
      return false;
    }
    
    // Sync geofences from server and restart tracking
    const geofences = await syncAndRestartGeofencing();
    
    // Start the background location tracking even if there are no geofences
    try {
      // Check if tracking is already started
      const hasStartedLocationUpdates = await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      if (hasStartedLocationUpdates) {
        console.log('[LocationService] Stopping existing location tracking before starting new session');
        await Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      }
      
      // Configure background tracking options based on platform
      const trackingOptions = {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: Platform.OS === 'ios' ? 180000 : 60000, // 3 min for iOS, 1 min for Android
        distanceInterval: 50, // Trigger updates when the device moves 50 meters
        foregroundService: Platform.OS === 'android' ? {
          notificationTitle: "Location Tracking",
          notificationBody: "Tracking your location for appointment detection",
          notificationColor: "#0066CC"
        } : undefined,
        // These settings help keep the tracking alive
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.Other,
        showsBackgroundLocationIndicator: true,
        // Use deferred updates for iOS to be more battery friendly
        deferredUpdatesInterval: Platform.OS === 'ios' ? 300000 : undefined, // 5 minutes
        deferredUpdatesDistance: Platform.OS === 'ios' ? 250 : undefined, // 250 meters
      };
      
      await Location.startLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME, trackingOptions);
      console.log('[LocationService] Background location tracking started successfully');
      
      // Verify tracking was actually started
      const isTrackingRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK_NAME);
      if (!isTrackingRunning) {
        console.warn('[LocationService] Background location tracking failed to start properly');
        return false;
      }
    } catch (trackingError) {
      console.error('[LocationService] Error starting background location tracking:', trackingError);
      return false;
    }
    
    // Add another location subscription as a fallback
    // This will ping more frequently when app is in foreground
    try {
      console.log('[LocationService] Setting up foreground location subscription as fallback');
      const foregroundSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 30000, // 30 seconds is typical for foreground
          distanceInterval: 25, // More sensitive in foreground: 25 meters
        },
        (location) => {
          console.log(`[LocationService] Foreground update: ${location.coords.latitude}, ${location.coords.longitude}`);
          // Process location through our manual geofence check
          (async () => {
            try {
              // Load stored geofences
              const storedGeofences = await loadGeofences();
              if (storedGeofences.length > 0) {
                // Check each geofence
                for (const fence of storedGeofences) {
                  const distance = calculateDistance(
                    location.coords.latitude,
                    location.coords.longitude,
                    fence.latitude,
                    fence.longitude
                  );
                  
                  const isInside = distance <= (fence.radius || 250);
                  console.log(`[LocationService] Foreground check - Geofence ${fence.call_id}: distance=${distance.toFixed(2)}m, inside=${isInside}`);
                  
                  // Check if we've already recorded being inside this geofence
                  const hasEntered = await hasEnteredGeofence(fence.call_id);
                  
                  // If we're inside and haven't recorded entry, simulate an entry event
                  if (isInside && !hasEntered) {
                    console.log(`[LocationService] Detected entry for geofence ${fence.call_id} via foreground tracking`);
                    
                    // Get tokens for API calls
                    const token = await AsyncStorage.getItem('clerk-token');
                    const userId = await AsyncStorage.getItem('userId');
                    
                    if (token && userId) {
                      try {
                        // Get battery status
                        const batteryStatus = await getBatteryStatus();
                        
                        // Record entry
                        await recordGeofenceEntry(fence.call_id);
                        
                        // Log entry to backend
                        await logGeofenceEvent(token, {
                          event_type: 'entry',
                          call_id: fence.call_id,
                          rep_id: userId,
                          timestamp: new Date().toISOString(),
                          battery_percentage: batteryStatus.batteryLevel,
                          is_charging: batteryStatus.isCharging
                        });
                        
                        // Send notification
                        if (geofenceMetadata[fence.call_id]) {
                          const { customerName, address } = geofenceMetadata[fence.call_id];
                          await sendStartRecordingNotification(fence.call_id, customerName, address);
                        } else {
                          await sendStartRecordingNotification(fence.call_id, 'Customer', 'this location');
                        }
                      } catch (error) {
                        console.error(`[LocationService] Error processing geofence entry in foreground: ${error}`);
                      }
                    }
                  }
                  // If we're outside and have recorded entry, simulate an exit event
                  else if (!isInside && hasEntered) {
                    console.log(`[LocationService] Detected exit for geofence ${fence.call_id} via foreground tracking`);
                    
                    // Get tokens for API calls
                    const token = await AsyncStorage.getItem('clerk-token');
                    const userId = await AsyncStorage.getItem('userId');
                    
                    if (token && userId) {
                      try {
                        // Get battery status
                        const batteryStatus = await getBatteryStatus();
                        
                        // Record exit
                        await recordGeofenceExit(fence.call_id);
                        
                        // Log exit to backend
                        await logGeofenceEvent(token, {
                          event_type: 'exit',
                          call_id: fence.call_id,
                          rep_id: userId,
                          timestamp: new Date().toISOString(),
                          battery_percentage: batteryStatus.batteryLevel,
                          is_charging: batteryStatus.isCharging
                        });
                        
                        // Log stop recording event
                        await logRecordingEvent(token, {
                          event_type: 'stop',
                          call_id: fence.call_id,
                          rep_id: userId,
                          battery_percentage: batteryStatus.batteryLevel,
                          is_charging: batteryStatus.isCharging
                        });
                      } catch (error) {
                        console.error(`[LocationService] Error processing geofence exit in foreground: ${error}`);
                      }
                    }
                  }
                }
              }
            } catch (error) {
              console.error('[LocationService] Error in foreground location processing:', error);
            }
          })();
        }
      );
      
      // Store the subscription for later removal
      // Note: In a production app, you'd need to clean this up when appropriate
      // For now, we'll let it run continuously
      console.log('[LocationService] Foreground fallback tracking established');
    } catch (error) {
      console.error('[LocationService] Error setting up foreground fallback tracking:', error);
      // Don't fail the whole initialization for this
    }
    
    return true;
  } catch (error) {
    console.error('[LocationService] Error initializing location tracking:', error);
    return false;
  }
};

/**
 * Log all active geofences (for debugging)
 */
export const logActiveGeofences = async (): Promise<void> => {
  try {
    console.log('===============================================');
    console.log('[GEOFENCE LOG] ACTIVE GEOFENCES');
    console.log('===============================================');
    
    // Check if geofencing is active
    const isGeofencingRunning = await Location.hasStartedGeofencingAsync(GEOFENCING_TASK_NAME);
    console.log(`[GEOFENCE LOG] Geofencing active: ${isGeofencingRunning}`);
    
    // Get locally stored geofences
    const storedGeofences = await loadGeofences();
    console.log(`[GEOFENCE LOG] Found ${storedGeofences.length} geofences in local storage`);
    
    if (storedGeofences.length > 0) {
      console.log('[GEOFENCE LOG] Local geofences:');
      storedGeofences.forEach((fence, index) => {
        console.log(`[GEOFENCE LOG] Local Geofence #${index + 1}:`);
        console.log(`  Call ID: ${fence.call_id}`);
        console.log(`  Coordinates: ${fence.latitude}, ${fence.longitude}`);
        console.log(`  Radius: ${fence.radius || 250} meters`);
        console.log(`  Address: ${fence.address || 'N/A'}`);
        console.log(`  Created: ${fence.created_at}`);
        
        // Check if this geofence has metadata
        if (geofenceMetadata[fence.call_id]) {
          console.log(`  Customer: ${geofenceMetadata[fence.call_id].customerName}`);
        } else {
          console.log(`  No customer metadata available`);
        }
      });
    } else {
      console.log('[GEOFENCE LOG] No geofences found in local storage');
    }
    
    // Get current location for reference
    try {
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest
      });
      
      console.log('[GEOFENCE LOG] Current location:');
      console.log(`  Latitude: ${currentLocation.coords.latitude}`);
      console.log(`  Longitude: ${currentLocation.coords.longitude}`);
      console.log(`  Accuracy: ${currentLocation.coords.accuracy} meters`);
      
      // Calculate distance to each geofence
      if (storedGeofences.length > 0) {
        console.log('[GEOFENCE LOG] Distance to each geofence:');
        storedGeofences.forEach((fence, index) => {
          // Simple distance calculation - not accounting for Earth's curvature, but close enough for debugging
          const latDiff = fence.latitude - currentLocation.coords.latitude;
          const lonDiff = fence.longitude - currentLocation.coords.longitude;
          const distanceSquared = (latDiff * latDiff) + (lonDiff * lonDiff);
          const approxDistanceInDegrees = Math.sqrt(distanceSquared);
          // Very rough conversion to meters (varies by latitude)
          const approxDistanceInMeters = approxDistanceInDegrees * 111000;
          
          console.log(`  Geofence #${index + 1} (${fence.call_id}): ~${approxDistanceInMeters.toFixed(0)} meters away`);
          
          // Check if user should be inside this geofence
          const isInside = approxDistanceInMeters < (fence.radius || 250);
          console.log(`  Should be inside: ${isInside}`);
        });
      }
    } catch (locationError) {
      console.error('[GEOFENCE LOG] Error getting current location:', locationError);
    }
    
    console.log('===============================================');
  } catch (error) {
    console.error('[GEOFENCE LOG] Error logging active geofences:', error);
  }
};

/**
 * Manually check if current location is within any geofences
 * This is useful for testing if spoofed locations are being recognized
 */
export const checkCurrentLocationAgainstGeofences = async (): Promise<void> => {
  try {
    console.log('===============================================');
    console.log('[GEOFENCE LOG] Manual geofence position check');
    console.log('===============================================');
    
    // Get current location
    const currentLocation = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest
    });
    
    console.log(`[GEOFENCE LOG] Current location: ${currentLocation.coords.latitude}, ${currentLocation.coords.longitude}`);
    console.log(`[GEOFENCE LOG] Accuracy: ${currentLocation.coords.accuracy} meters`);
    
    // Load stored geofences
    const storedGeofences = await loadGeofences();
    console.log(`[GEOFENCE LOG] Checking against ${storedGeofences.length} geofences`);
    
    if (storedGeofences.length === 0) {
      console.log('[GEOFENCE LOG] No geofences to check against');
      return;
    }
    
    // Check each geofence
    for (const fence of storedGeofences) {
      // Calculate distance to geofence center
      const distance = calculateDistance(
        currentLocation.coords.latitude, 
        currentLocation.coords.longitude, 
        fence.latitude, 
        fence.longitude
      );
      
      const isInside = distance <= (fence.radius || 250);
      console.log(`[GEOFENCE LOG] Geofence ${fence.call_id}:`);
      console.log(`  - Coordinates: ${fence.latitude}, ${fence.longitude}`);
      console.log(`  - Distance: ${distance.toFixed(2)} meters`);
      console.log(`  - Radius: ${fence.radius || 250} meters`);
      console.log(`  - Inside: ${isInside ? 'YES' : 'NO'}`);
      
      // Check if we've recorded being inside this geofence
      const hasEntered = await hasEnteredGeofence(fence.call_id);
      console.log(`  - Recorded as entered: ${hasEntered ? 'YES' : 'NO'}`);
    }
    
    // Check if the active monitoring agrees with our manual check
    const isGeofencingRunning = await Location.hasStartedGeofencingAsync(GEOFENCING_TASK_NAME);
    console.log(`[GEOFENCE LOG] Geofencing active: ${isGeofencingRunning}`);
    
    console.log('===============================================');
  } catch (error) {
    console.error('[GEOFENCE LOG] Error checking location against geofences:', error);
  }
};

/**
 * Calculate distance in meters between two coordinates using Haversine formula
 */
const calculateDistance = (
  lat1: number, 
  lon1: number, 
  lat2: number, 
  lon2: number
): number => {
  const R = 6371000; // Earth radius in meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};