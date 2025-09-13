import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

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
      await Notifications.setNotificationChannelAsync('recording-notifications', {
        name: 'Recording Notifications',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
        sound: true,
      });
    }
    
    return true;
  } catch (error) {
    console.error('[Notifications] Error setting up notifications:', error);
    return false;
  }
};

/**
 * Sends a notification to prompt the user to start recording
 * @param callId - The ID of the call to associate with recording
 * @param customerName - Customer name to display in notification
 * @param address - Address of the appointment
 * @returns ID of the notification if successful, undefined if error
 */
export const sendStartRecordingNotification = async (
  callId: string,
  customerName: string,
  address: string
): Promise<string | undefined> => {
  try {
    // Ensure permissions are granted
    const hasPermission = await registerForPushNotificationsAsync();
    if (!hasPermission) {
      console.warn('[Notifications] Cannot send notification - no permission');
      return undefined;
    }
    
    // Send the notification
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Start Recording',
        body: `You've arrived at ${customerName}'s location. Tap to start recording.`,
        data: {
          type: 'start_recording',
          callId,
          customerName,
          address
        },
        sound: true,
      },
      trigger: null, // Show immediately
    });
    
    console.log('[Notifications] Recording notification sent with ID:', notificationId);
    return notificationId;
  } catch (error) {
    console.error('[Notifications] Error sending recording notification:', error);
    return undefined;
  }
};

/**
 * Adds a notification response listener for handling taps on notifications
 * @param callback Function to call when a notification is tapped
 * @returns Subscription object that can be used to remove the listener
 */
export const addNotificationResponseListener = (
  callback: (response: Notifications.NotificationResponse) => void
) => {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const { data } = response.notification.request.content;
    
    if (data?.type === 'start_recording') {
      console.log('[Notifications] Recording notification tapped:', data);
      callback(response);
    }
  });
};

/**
 * Removes all pending (not yet delivered) notifications
 */
export const cancelAllPendingNotifications = async () => {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    console.error('[Notifications] Error canceling notifications:', error);
  }
}; 