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
      await Notifications.setNotificationChannelAsync('text-message-notifications', {
        name: 'Text Message Notifications',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
        sound: 'default',
      });
    }
    
    return true;
  } catch (error) {
    console.error('[Notifications] Error setting up text message notifications:', error);
    return false;
  }
};

/**
 * Sends a local notification for a new text message
 * @param callId - The ID of the call (appointment) related to this message
 * @param customerName - Customer name to display in notification
 * @param message - The message text to show in the notification
 * @param phoneNumber - Customer phone number for navigation
 * @param companyId - Company ID for the conversation
 * @returns ID of the notification if successful, undefined if error
 */
export const sendTextMessageNotification = async (
  callId: string,
  customerName: string,
  message: string,
  phoneNumber: string,
  companyId: string
): Promise<string | undefined> => {
  try {
    // Ensure permissions are granted
    const hasPermission = await registerForPushNotificationsAsync();
    if (!hasPermission) {
      console.warn('[Notifications] Cannot send notification - no permission');
      return undefined;
    }
    
    console.log('[Notifications] Sending text message notification for call:', callId);
    
    // Prepare a truncated message if it's too long
    const MAX_PREVIEW_LENGTH = 100;
    const messagePreview = message.length > MAX_PREVIEW_LENGTH 
      ? `${message.substring(0, MAX_PREVIEW_LENGTH)}...` 
      : message;
    
    // Create notification data
    const notificationData = {
      type: 'customer_text_message',
      call_id: callId,
      customerName: customerName,
      phoneNumber: phoneNumber,
      company_id: companyId,
      message: message,
      timestamp: new Date().toISOString()
    };
    
    // Configure notification options with high priority
    const notificationContent: Notifications.NotificationContentInput = {
      title: `New message from ${customerName}`,
      body: messagePreview,
      data: notificationData,
      sound: 'default',
      priority: 'high',
    };
    
    // Platform-specific configurations are handled by Expo Notifications
    // Instead of setting android/ios properties directly (which would cause type errors)
    // We'll use the standard properties that work across platforms
    
    // Send the notification
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: notificationContent,
      trigger: null, // Show immediately
    });
    
    console.log('[Notifications] Text message notification sent with ID:', notificationId);
    return notificationId;
  } catch (error) {
    console.error('[Notifications] Error sending text message notification:', error);
    return undefined;
  }
};

/**
 * Adds a notification response listener for handling taps on text message notifications
 * @param callback Function to call when a notification is tapped
 * @returns Subscription object that can be used to remove the listener
 */
export const addTextMessageNotificationResponseListener = (
  callback: (response: Notifications.NotificationResponse) => void
) => {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const { data } = response.notification.request.content;
    
    if (data?.type === 'customer_text_message') {
      console.log('[Notifications] Text message notification tapped:', data);
      callback(response);
    }
  });
}; 