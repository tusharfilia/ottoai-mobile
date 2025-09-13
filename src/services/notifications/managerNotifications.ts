import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Registers for notification permissions
 * Must be called before sending notifications
 */
export const registerForPushNotificationsAsync = async () => {
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    if (finalStatus !== 'granted') {
      console.warn('[Notifications] Permission not granted for notifications');
      return false;
    }
    
    // Required additional settings for Android
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('manager-notifications', {
        name: 'Manager Notifications',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
        sound: true,
      });
    }
    
    return true;
  } catch (error) {
    console.error('[Notifications] Error setting up manager notifications:', error);
    return false;
  }
};

/**
 * Adds a listener for unassigned appointment notifications
 * @param handler The handler function for notification responses
 * @returns A subscription that can be used to remove the listener
 */
export const addUnassignedAppointmentListener = (
  handler: (response: Notifications.NotificationResponse) => void
): Notifications.Subscription => {
  console.log('[Notifications] Adding unassigned appointment notification listener');
  return Notifications.addNotificationResponseReceivedListener(handler);
}; 