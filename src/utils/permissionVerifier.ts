import * as Location from 'expo-location';
import { Platform, Alert, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';

/**
 * Verifies and requests all required permissions for the app
 * @returns Object with status of each permission
 */
export const verifyAllPermissions = async () => {
  console.log('[PermissionVerifier] Starting permission verification');
  
  const results = {
    foregroundLocation: false,
    backgroundLocation: false,
    notifications: false
  };
  
  // Check foreground location permission
  try {
    console.log('[PermissionVerifier] Checking foreground location permission');
    const { status: foregroundStatus } = await Location.getForegroundPermissionsAsync();
    
    console.log('[PermissionVerifier] Current foreground location status:', foregroundStatus);
    
    if (foregroundStatus !== 'granted') {
      // Request permissions
      console.log('[PermissionVerifier] Requesting foreground location permission');
      // Use setTimeout to add a slight delay before requesting permissions (iOS workaround)
      await new Promise(resolve => setTimeout(resolve, 500));
      const { status } = await Location.requestForegroundPermissionsAsync();
      results.foregroundLocation = status === 'granted';
      console.log('[PermissionVerifier] Foreground permission request result:', status);
    } else {
      results.foregroundLocation = true;
    }
    
    console.log('[PermissionVerifier] Foreground location permission:', results.foregroundLocation ? 'granted' : 'denied');
    
    // Only proceed with background permission if foreground is granted
    if (results.foregroundLocation) {
      console.log('[PermissionVerifier] Checking background location permission');
      const { status: backgroundStatus } = await Location.getBackgroundPermissionsAsync();
      console.log('[PermissionVerifier] Current background location status:', backgroundStatus);
      
      if (backgroundStatus !== 'granted') {
        // Add delay before requesting background permissions
        await new Promise(resolve => setTimeout(resolve, 500));
        console.log('[PermissionVerifier] Requesting background location permission');
        try {
          const { status } = await Location.requestBackgroundPermissionsAsync();
          results.backgroundLocation = status === 'granted';
          console.log('[PermissionVerifier] Background permission request result:', status);
          
          // On iOS, we may need to show an alert explaining why background location is needed
          if (Platform.OS === 'ios' && status !== 'granted') {
            Alert.alert(
              'Background Location Required',
              'TrueView needs to monitor your location in the background to detect when you arrive at appointments. Please go to Settings and enable "Always" location access.',
              [
                { 
                  text: 'Open Settings', 
                  onPress: () => Linking.openSettings() 
                },
                {
                  text: 'Cancel',
                  style: 'cancel'
                }
              ]
            );
          }
        } catch (permError) {
          console.error('[PermissionVerifier] Error requesting background permissions:', permError);
        }
      } else {
        results.backgroundLocation = true;
      }
      
      console.log('[PermissionVerifier] Background location permission:', results.backgroundLocation ? 'granted' : 'denied');
    }
  } catch (error) {
    console.error('[PermissionVerifier] Error verifying location permissions:', error);
  }
  
  // Check notification permission
  try {
    console.log('[PermissionVerifier] Checking notification permission');
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    console.log('[PermissionVerifier] Current notification status:', existingStatus);
    
    if (existingStatus !== 'granted') {
      console.log('[PermissionVerifier] Requesting notification permission');
      const { status } = await Notifications.requestPermissionsAsync();
      results.notifications = status === 'granted';
      console.log('[PermissionVerifier] Notification permission request result:', status);
    } else {
      results.notifications = true;
    }
    
    console.log('[PermissionVerifier] Notification permission:', results.notifications ? 'granted' : 'denied');
  } catch (error) {
    console.error('[PermissionVerifier] Error verifying notification permissions:', error);
  }
  
  // Log overall results
  console.log('[PermissionVerifier] Permission verification complete:', results);
  
  return results;
}; 