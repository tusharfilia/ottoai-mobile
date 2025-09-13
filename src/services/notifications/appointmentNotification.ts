import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Storage key for pending appointment notifications
const PENDING_APPOINTMENTS_KEY = 'PENDING_APPOINTMENTS';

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
      await Notifications.setNotificationChannelAsync('appointment-notifications', {
        name: 'Appointment Notifications',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
        sound: true,
      });
    }
    
    return true;
  } catch (error) {
    console.error('[Notifications] Error setting up appointment notifications:', error);
    return false;
  }
};

/**
 * Adds a listener for appointment assignment notifications
 * @param handler The handler function for notification responses
 * @returns A subscription that can be used to remove the listener
 */
export const addAppointmentNotificationListener = (
  callback: (response: Notifications.NotificationResponse) => void
): Notifications.Subscription => {
  console.log('[Notifications] Adding appointment notification listener');
  return Notifications.addNotificationResponseReceivedListener((notification) => {
    // Only process notifications of type 'appointment_assignment'
    const data = notification.notification.request.content.data;
    if (data && data.type === 'appointment_assignment') {
      console.log('[Notifications] Received appointment assignment notification', notification);
      callback(notification);
    }
  });
};

/**
 * Store a pending appointment notification
 * @param notificationId - ID of the notification
 * @param notificationData - Data from the notification
 */
export const storePendingAppointment = async (
  notificationId: string,
  notificationData: any
): Promise<void> => {
  try {
    // Get existing pending appointments
    const storedDataJson = await AsyncStorage.getItem(PENDING_APPOINTMENTS_KEY);
    const storedData = storedDataJson ? JSON.parse(storedDataJson) : {};
    
    // Add the new notification
    storedData[notificationId] = {
      ...notificationData,
      timestamp: new Date().toISOString(),
    };
    
    // Save the updated data
    await AsyncStorage.setItem(PENDING_APPOINTMENTS_KEY, JSON.stringify(storedData));
    console.log(`[Notifications] Stored pending appointment: ${notificationId}`);
  } catch (error) {
    console.error('[Notifications] Error storing pending appointment:', error);
  }
};

/**
 * Get all pending appointment notifications
 * @returns Object with all pending notifications
 */
export const getPendingAppointments = async (): Promise<Record<string, any>> => {
  try {
    const storedDataJson = await AsyncStorage.getItem(PENDING_APPOINTMENTS_KEY);
    return storedDataJson ? JSON.parse(storedDataJson) : {};
  } catch (error) {
    console.error('[Notifications] Error getting pending appointments:', error);
    return {};
  }
};

/**
 * Get the most recent pending appointment notification
 * @returns The most recent notification data or null if none exists
 */
export const getMostRecentPendingAppointment = async (): Promise<{
  id: string;
  data: any;
} | null> => {
  try {
    const pendingAppointments = await getPendingAppointments();
    
    // If no pending appointments, return null
    if (!pendingAppointments || Object.keys(pendingAppointments).length === 0) {
      return null;
    }
    
    // Find the most recent appointment by timestamp
    let mostRecentId = '';
    let mostRecentData = null;
    let mostRecentTime = new Date(0); // Start with oldest possible date
    
    for (const [id, data] of Object.entries(pendingAppointments)) {
      const timestamp = new Date(data.timestamp);
      if (timestamp > mostRecentTime) {
        mostRecentTime = timestamp;
        mostRecentId = id;
        mostRecentData = data;
      }
    }
    
    if (!mostRecentId || !mostRecentData) {
      return null;
    }
    
    return {
      id: mostRecentId,
      data: mostRecentData,
    };
  } catch (error) {
    console.error('[Notifications] Error getting most recent pending appointment:', error);
    return null;
  }
};

/**
 * Remove a pending appointment notification
 * @param notificationId - ID of the notification to remove
 */
export const removePendingAppointment = async (notificationId: string): Promise<void> => {
  try {
    const pendingAppointments = await getPendingAppointments();
    
    // If the notification doesn't exist, do nothing
    if (!pendingAppointments[notificationId]) {
      return;
    }
    
    // Remove the notification
    delete pendingAppointments[notificationId];
    
    // Save the updated data
    await AsyncStorage.setItem(PENDING_APPOINTMENTS_KEY, JSON.stringify(pendingAppointments));
    console.log(`[Notifications] Removed pending appointment: ${notificationId}`);
  } catch (error) {
    console.error('[Notifications] Error removing pending appointment:', error);
  }
}; 