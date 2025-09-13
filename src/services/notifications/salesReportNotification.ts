import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@clerk/clerk-expo';

// API base URL
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';

// Storage key for pending sales report notifications
const PENDING_SALES_REPORTS_KEY = 'PENDING_SALES_REPORTS';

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
      await Notifications.setNotificationChannelAsync('sales-report-notifications', {
        name: 'Sales Report Notifications',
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
 * Register the device's Expo push token with the backend
 */
export const registerExpoPushToken = async (userId: string, token: string, authToken: string) => {
  try {
    console.log('[Notifications] Registering Expo push token with backend');
    
    const url = new URL(`${API_BASE_URL}/mobile/register-push-token`);
    url.searchParams.append('user_id', userId);
    url.searchParams.append('expo_push_token', token);
    
    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Notifications] Failed to register push token:', errorText);
      return false;
    }
    
    const result = await response.json();
    console.log('[Notifications] Push token registered successfully:', result);
    return true;
  } catch (error) {
    console.error('[Notifications] Error registering push token:', error);
    return false;
  }
};

/**
 * Get the Expo push token and register it with the backend
 */
export const getAndRegisterPushToken = async () => {
  try {
    // First ensure we have permission
    const hasPermission = await registerForPushNotificationsAsync();
    if (!hasPermission) {
      return null;
    }
    
    // Get the token
    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: process.env.EXPO_PUBLIC_PROJECT_ID,
    });
    
    const token = tokenData.data;
    console.log('[Notifications] Expo push token:', token);
    
    // Store token locally
    await AsyncStorage.setItem('expo_push_token', token);
    
    // Get user ID and auth token
    const userId = await AsyncStorage.getItem('userId');
    const authToken = await AsyncStorage.getItem('clerk-token');
    
    if (userId && authToken) {
      // Register with backend
      await registerExpoPushToken(userId, token, authToken);
    } else {
      console.warn('[Notifications] Could not register push token - missing user ID or auth token');
    }
    
    return token;
  } catch (error) {
    console.error('[Notifications] Error getting push token:', error);
    return null;
  }
};

/**
 * Hook to manage Expo push tokens
 */
export const useExpoPushToken = () => {
  const { userId, getToken } = useAuth();
  
  const registerToken = async () => {
    try {
      // First ensure we have permission
      const hasPermission = await registerForPushNotificationsAsync();
      if (!hasPermission) {
        return null;
      }
      
      // Get the token
      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: process.env.EXPO_PUBLIC_PROJECT_ID,
      });
      
      const pushToken = tokenData.data;
      console.log('[Notifications] Expo push token:', pushToken);
      
      // Store token locally
      await AsyncStorage.setItem('expo_push_token', pushToken);
      
      if (userId) {
        // Get auth token
        const authToken = await getToken();
        
        if (authToken) {
          // Register with backend
          await registerExpoPushToken(userId, pushToken, authToken);
        } else {
          console.warn('[Notifications] Could not register push token - missing auth token');
        }
      } else {
        console.warn('[Notifications] Could not register push token - missing user ID');
      }
      
      return pushToken;
    } catch (error) {
      console.error('[Notifications] Error registering push token:', error);
      return null;
    }
  };
  
  return { registerToken };
};

/**
 * Sends a notification to prompt the user to complete a sales report
 * @param callId - The ID of the call to associate with the report
 * @param customerName - Customer name to display in notification
 * @param appointmentDate - Date of the appointment (optional)
 * @returns ID of the notification if successful, undefined if error
 */
export const sendSalesReportNotification = async (
  callId: string,
  customerName: string,
  appointmentDate?: string
): Promise<string | undefined> => {
  try {
    // Ensure permissions are granted
    const hasPermission = await registerForPushNotificationsAsync();
    if (!hasPermission) {
      console.warn('[Notifications] Cannot send notification - no permission');
      return undefined;
    }
    
    console.log('[Notifications] Sending sales report notification for call:', callId);
    
    // Create notification data
    const notificationData = {
      type: 'sales_report',
      callId,
      customerName,
      appointmentDate,
      timestamp: new Date().toISOString()
    };
    
    // Configure notification options with critical priority
    const notificationContent: Notifications.NotificationContentInput = {
      title: 'Sales Report Required',
      body: `Please complete the sales report for your appointment with ${customerName}.`,
      data: notificationData,
      sound: true,
      priority: 'high', // High priority to ensure it shows up
    };
    
    // Add additional platform-specific options
    if (Platform.OS === 'android') {
      notificationContent.android = {
        channelId: 'sales-report-notifications',
        priority: 'max',
        sticky: false,
        color: '#0066cc',
      };
    } else if (Platform.OS === 'ios') {
      notificationContent.ios = {
        sound: true,
        _displayInForeground: true,
      };
    }
    
    // Send the notification
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: notificationContent,
      trigger: null, // Show immediately
    });
    
    // Store notification data for later retrieval
    await storePendingSalesReport(notificationId, notificationData);
    
    console.log('[Notifications] Sales report notification sent with ID:', notificationId);
    return notificationId;
  } catch (error) {
    console.error('[Notifications] Error sending sales report notification:', error);
    return undefined;
  }
};

/**
 * Stores notification data for later retrieval
 * @param notificationId - ID of the scheduled notification
 * @param notificationData - Data associated with the notification
 */
export const storePendingSalesReport = async (
  notificationId: string,
  notificationData: any
) => {
  try {
    // Get existing pending reports
    const pendingReportsJSON = await AsyncStorage.getItem(PENDING_SALES_REPORTS_KEY);
    const pendingReports = pendingReportsJSON ? JSON.parse(pendingReportsJSON) : {};
    
    // Add new notification data
    pendingReports[notificationId] = {
      ...notificationData,
      createdAt: new Date().toISOString()
    };
    
    // Save back to storage
    await AsyncStorage.setItem(PENDING_SALES_REPORTS_KEY, JSON.stringify(pendingReports));
  } catch (error) {
    console.error('[Notifications] Error storing pending sales report:', error);
  }
};

/**
 * Gets all pending sales report notifications
 * @returns Object with notification IDs as keys and notification data as values
 */
export const getPendingSalesReports = async () => {
  try {
    const pendingReportsJSON = await AsyncStorage.getItem(PENDING_SALES_REPORTS_KEY);
    return pendingReportsJSON ? JSON.parse(pendingReportsJSON) : {};
  } catch (error) {
    console.error('[Notifications] Error getting pending sales reports:', error);
    return {};
  }
};

/**
 * Gets the most recent pending sales report notification
 * @returns The most recent notification data, or null if none exist
 */
export const getMostRecentPendingSalesReport = async () => {
  try {
    const pendingReports = await getPendingSalesReports();
    const notificationIds = Object.keys(pendingReports);
    
    if (notificationIds.length === 0) {
      return null;
    }
    
    // Find the most recent notification
    let mostRecentId = notificationIds[0];
    let mostRecentTime = new Date(pendingReports[mostRecentId].createdAt).getTime();
    
    for (let i = 1; i < notificationIds.length; i++) {
      const currentId = notificationIds[i];
      const currentTime = new Date(pendingReports[currentId].createdAt).getTime();
      
      if (currentTime > mostRecentTime) {
        mostRecentId = currentId;
        mostRecentTime = currentTime;
      }
    }
    
    return {
      id: mostRecentId,
      ...pendingReports[mostRecentId]
    };
  } catch (error) {
    console.error('[Notifications] Error getting most recent pending sales report:', error);
    return null;
  }
};

/**
 * Removes a pending sales report notification
 * @param notificationId - ID of the notification to remove
 */
export const removePendingSalesReport = async (notificationId: string) => {
  try {
    // Get existing pending reports
    const pendingReportsJSON = await AsyncStorage.getItem(PENDING_SALES_REPORTS_KEY);
    const pendingReports = pendingReportsJSON ? JSON.parse(pendingReportsJSON) : {};
    
    // Remove the specified notification
    if (pendingReports[notificationId]) {
      delete pendingReports[notificationId];
      
      // Save back to storage
      await AsyncStorage.setItem(PENDING_SALES_REPORTS_KEY, JSON.stringify(pendingReports));
      
      // Also cancel the notification if it's still pending
      await Notifications.cancelScheduledNotificationAsync(notificationId);
    }
  } catch (error) {
    console.error('[Notifications] Error removing pending sales report:', error);
  }
};

/**
 * Adds a notification response listener for handling taps on sales report notifications
 * @param callback Function to call when a sales report notification is tapped
 * @returns Subscription object that can be used to remove the listener
 */
export const addSalesReportNotificationListener = (
  callback: (response: Notifications.NotificationResponse) => void
) => {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const { data } = response.notification.request.content;
    
    if (data?.type === 'sales_report') {
      console.log('[Notifications] Sales report notification tapped:', data);
      callback(response);
    }
  });
}; 