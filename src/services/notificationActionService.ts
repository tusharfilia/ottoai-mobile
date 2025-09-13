import * as Notifications from 'expo-notifications';
import { addNotificationResponseListener } from './notifications/recordingNotification';
import { addSalesReportNotificationListener } from './notifications/salesReportNotification';
import { addUnassignedAppointmentListener } from './notifications/managerNotifications';
import { addAppointmentNotificationListener } from './notifications/appointmentNotification';
import { addTextMessageNotificationResponseListener } from './notifications/textMessageNotification';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { navigate } from '../../App'; // Import the navigation function

// Store for any active subscriptions
let activeSubscriptions: Notifications.Subscription[] = [];

/**
 * Initialize the notification action service
 * This sets up listeners for notification actions without requiring React hooks
 */
export const initializeNotificationActions = () => {
  // Clean up any existing subscriptions
  cleanupNotificationActions();
  
  // Set up recording notification listener
  const recordingSubscription = addNotificationResponseListener(async (response) => {
    try {
      const data = response.notification.request.content.data;
      
      // Handle recording notifications
      if (data?.type === 'start_recording' && data.callId) {
        // Store the notification data so it can be handled by the recording screen
        await AsyncStorage.setItem('pending_recording_notification', JSON.stringify({
          callId: data.callId,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          address: data.address || 'location'
        }));
        
        // The actual recording will be started by the AudioRecordingScreen
        console.log('[NotificationActionService] Stored recording request for call:', data.callId);
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling recording notification response:', error);
    }
  });
  
  // Set up sales report notification listener
  const salesReportSubscription = addSalesReportNotificationListener(async (response) => {
    try {
      console.log('[NotificationActionService] Sales report notification received');
      const data = response.notification.request.content.data;
      
      // Handle sales report notifications
      if (data?.type === 'sales_report' && data.callId) {
        console.log('[NotificationActionService] Processing sales report notification for call:', data.callId);
        
        // Store the notification data - still useful as a backup
        await AsyncStorage.setItem('pending_sales_report_notification', JSON.stringify({
          callId: data.callId,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          appointmentDate: data.appointmentDate
        }));
        
        // Directly navigate to the form when notification is tapped
        console.log('[NotificationActionService] Navigating to SalesReportForm');
        navigate('SalesReportForm', {
          callId: data.callId,
          customerName: data.customerName || 'Customer',
          appointmentDate: data.appointmentDate,
          notificationId: response.notification.request.identifier
        });
      } else {
        console.warn('[NotificationActionService] Received sales report notification but missing required data');
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling sales report notification response:', error);
    }
  });
  
  // Set up unassigned appointment notification listener for managers
  const unassignedAppointmentSubscription = addUnassignedAppointmentListener(async (response) => {
    try {
      console.log('[NotificationActionService] Unassigned appointment notification received');
      const data = response.notification.request.content.data;
      
      // Handle unassigned appointment notifications
      if (data?.type === 'unassigned_appointment' && data.callId) {
        console.log('[NotificationActionService] Processing unassigned appointment notification for call:', data.callId);
        
        // Store the notification data
        await AsyncStorage.setItem('pending_unassigned_appointment_notification', JSON.stringify({
          callId: data.callId,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          appointmentDate: data.appointmentDate
        }));
        
        // Navigate to the call assignment screen when notification is tapped
        console.log('[NotificationActionService] Navigating to CallAssignment');
        navigate('CallAssignment');
      } else {
        console.warn('[NotificationActionService] Received unassigned appointment notification but missing required data');
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling unassigned appointment notification response:', error);
    }
  });
  
  // Set up appointment assignment notification listener for sales reps
  const appointmentAssignmentSubscription = addAppointmentNotificationListener(async (response) => {
    try {
      console.log('[NotificationActionService] Appointment assignment notification received');
      const data = response.notification.request.content.data;
      
      // Handle appointment assignment notifications
      if (data?.type === 'appointment_assignment' && data.callId) {
        console.log('[NotificationActionService] Processing appointment assignment notification for call:', data.callId);
        
        // Store the notification data
        await AsyncStorage.setItem('pending_appointment_notification', JSON.stringify({
          callId: data.callId,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          appointmentDate: data.appointmentDate,
          address: data.address || 'No address provided'
        }));
        
        // Navigate to the appointments screen when notification is tapped
        console.log('[NotificationActionService] Navigating to MyAppointments');
        navigate('MyAppointments');
      } else {
        console.warn('[NotificationActionService] Received appointment assignment notification but missing required data');
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling appointment assignment notification response:', error);
    }
  });

  // --- Add new follow-up system notification listeners ---
  
  // Customer response reminder notification handler
  const customerResponseReminderSubscription = Notifications.addNotificationResponseReceivedListener(async (response) => {
    try {
      const data = response.notification.request.content.data;
      
      if (data?.type === 'customer_response_reminder' && data.call_id) {
        console.log('[NotificationActionService] Processing customer response reminder for call:', data.call_id);
        
        // Store notification data
        await AsyncStorage.setItem('pending_customer_response_reminder', JSON.stringify({
          callId: data.call_id,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          phoneNumber: data.phoneNumber
        }));
        
        // Navigate to conversation screen with this customer
        console.log('[NotificationActionService] Navigating to Conversation screen');
        navigate('Conversation', {
          callId: data.call_id,
          customerName: data.customerName || 'Customer',
          customerPhone: data.phoneNumber,
          // Add a default companyId or fetch from data if available
          companyId: data.company_id || 'default_company_id'
        });
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling customer response reminder:', error);
    }
  });
  
  // No customer response reminder notification handler
  const noCustomerResponseReminderSubscription = Notifications.addNotificationResponseReceivedListener(async (response) => {
    try {
      const data = response.notification.request.content.data;
      
      if (data?.type === 'no_customer_response_reminder' && data.call_id) {
        console.log('[NotificationActionService] Processing no customer response reminder for call:', data.call_id);
        
        // Store notification data
        await AsyncStorage.setItem('pending_no_customer_response_reminder', JSON.stringify({
          callId: data.call_id,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          phoneNumber: data.phoneNumber
        }));
        
        // Navigate to conversation screen with this customer
        console.log('[NotificationActionService] Navigating to Conversation screen');
        navigate('Conversation', {
          callId: data.call_id,
          customerName: data.customerName || 'Customer',
          customerPhone: data.phoneNumber,
          // Add a default companyId or fetch from data if available
          companyId: data.company_id || 'default_company_id'
        });
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling no customer response reminder:', error);
    }
  });
  
  // Status update reminder notification handler
  const statusUpdateReminderSubscription = Notifications.addNotificationResponseReceivedListener(async (response) => {
    try {
      const data = response.notification.request.content.data;
      
      if (data?.type === 'status_update_reminder' && data.call_id) {
        console.log('[NotificationActionService] Processing status update reminder for call:', data.call_id);
        
        // Store notification data
        await AsyncStorage.setItem('pending_status_update_reminder', JSON.stringify({
          callId: data.call_id,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer'
        }));
        
        // Navigate to appointment details to update status
        console.log('[NotificationActionService] Navigating to AppointmentDetails screen');
        navigate('AppointmentDetails', {
          callId: data.call_id,
          showStatusUpdateModal: true
        });
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling status update reminder:', error);
    }
  });
  
  // Still deciding reminder notification handler
  const stillDecidingReminderSubscription = Notifications.addNotificationResponseReceivedListener(async (response) => {
    try {
      const data = response.notification.request.content.data;
      
      if (data?.type === 'still_deciding_reminder' && data.call_id) {
        console.log('[NotificationActionService] Processing still deciding reminder for call:', data.call_id);
        
        // Store notification data
        await AsyncStorage.setItem('pending_still_deciding_reminder', JSON.stringify({
          callId: data.call_id,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer'
        }));
        
        // Navigate to appointment details to update status
        console.log('[NotificationActionService] Navigating to AppointmentDetails screen');
        navigate('AppointmentDetails', {
          callId: data.call_id,
          showStatusUpdateModal: true
        });
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling still deciding reminder:', error);
    }
  });
  
  // Add text message notification listener
  const textMessageSubscription = addTextMessageNotificationResponseListener(async (response) => {
    try {
      const data = response.notification.request.content.data;
      
      if (data?.type === 'customer_text_message' && data.call_id) {
        console.log('[NotificationActionService] Processing text message notification for call:', data.call_id);
        
        // Store notification data
        await AsyncStorage.setItem('pending_text_message_notification', JSON.stringify({
          callId: data.call_id,
          notificationId: response.notification.request.identifier,
          timestamp: new Date().toISOString(),
          customerName: data.customerName || 'Customer',
          phoneNumber: data.phoneNumber,
          message: data.message
        }));
        
        // Navigate to conversation screen with this customer
        console.log('[NotificationActionService] Navigating to Conversation screen');
        navigate('Conversation', {
          callId: data.call_id,
          customerName: data.customerName || 'Customer',
          customerPhone: data.phoneNumber,
          companyId: data.company_id || 'default_company_id'
        });
      }
    } catch (error) {
      console.error('[NotificationActionService] Error handling text message notification:', error);
    }
  });
  
  // Store all subscriptions for cleanup
  activeSubscriptions = [
    recordingSubscription, 
    salesReportSubscription, 
    unassignedAppointmentSubscription,
    appointmentAssignmentSubscription,
    customerResponseReminderSubscription,
    noCustomerResponseReminderSubscription,
    statusUpdateReminderSubscription,
    stillDecidingReminderSubscription,
    textMessageSubscription
  ];
  
  console.log('[NotificationActionService] Notification action listeners initialized');
  return activeSubscriptions;
};

/**
 * Clean up the notification action service
 */
export const cleanupNotificationActions = () => {
  if (activeSubscriptions.length > 0) {
    activeSubscriptions.forEach(subscription => subscription.remove());
    activeSubscriptions = [];
    console.log('[NotificationActionService] Notification action listeners cleaned up');
  }
};

/**
 * Check if there's a pending recording notification
 * To be called by the AudioRecordingScreen when it mounts
 */
export const checkPendingRecordingNotification = async () => {
  try {
    const pendingData = await AsyncStorage.getItem('pending_recording_notification');
    
    if (pendingData) {
      // Clear the pending notification so it's not processed again
      await AsyncStorage.removeItem('pending_recording_notification');
      
      return JSON.parse(pendingData);
    }
    
    return null;
  } catch (error) {
    console.error('[NotificationActionService] Error checking pending recording notification:', error);
    return null;
  }
};

/**
 * Check if there's a pending sales report notification
 * To be called by the SalesReportFormScreen when it mounts or the app starts
 */
export const checkPendingSalesReportNotification = async () => {
  try {
    const pendingData = await AsyncStorage.getItem('pending_sales_report_notification');
    
    if (pendingData) {
      // Clear the pending notification so it's not processed again
      await AsyncStorage.removeItem('pending_sales_report_notification');
      
      return JSON.parse(pendingData);
    }
    
    return null;
  } catch (error) {
    console.error('[NotificationActionService] Error checking pending sales report notification:', error);
    return null;
  }
};

/**
 * Check if there's a pending appointment assignment notification
 * To be called by the MyAppointmentsScreen when it mounts or the app starts
 */
export const checkPendingAppointmentNotification = async () => {
  try {
    const pendingData = await AsyncStorage.getItem('pending_appointment_notification');
    
    if (pendingData) {
      // Clear the pending notification so it's not processed again
      await AsyncStorage.removeItem('pending_appointment_notification');
      
      return JSON.parse(pendingData);
    }
    
    return null;
  } catch (error) {
    console.error('[NotificationActionService] Error checking pending appointment notification:', error);
    return null;
  }
};

/**
 * Check if there's a pending status update reminder notification
 * To be called by the AppointmentDetailsScreen when it mounts
 */
export const checkPendingStatusUpdateReminder = async () => {
  try {
    const pendingData = await AsyncStorage.getItem('pending_status_update_reminder');
    
    if (pendingData) {
      // Clear the pending notification so it's not processed again
      await AsyncStorage.removeItem('pending_status_update_reminder');
      
      return JSON.parse(pendingData);
    }
    
    return null;
  } catch (error) {
    console.error('[NotificationActionService] Error checking pending status update reminder:', error);
    return null;
  }
}; 