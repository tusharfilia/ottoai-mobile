import React, { useEffect, useState, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ClerkProvider, useAuth } from '@clerk/clerk-expo';
import { initializeLocationTracking } from './src/services/locationService';
import { 
  registerForPushNotificationsAsync as registerForSalesReportNotifications,
  getAndRegisterPushToken 
} from './src/services/notifications/salesReportNotification';
import { registerForPushNotificationsAsync as registerForAppointmentNotifications } from './src/services/notifications/appointmentNotification';
import { 
  initializeNotificationActions, 
  cleanupNotificationActions,
  checkPendingSalesReportNotification,
  checkPendingAppointmentNotification 
} from './src/services/notificationActionService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { verifyAllPermissions } from './src/utils/permissionVerifier';
import { Alert, Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { RoleProvider } from './src/auth/RoleContext';

// Configure the notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Import AppNavigation
import AppNavigator, { RootStackParamList } from './src/navigation/AppNavigation';
import { createNavigationContainerRef } from '@react-navigation/native';

// Create navigation reference for deep linking from notifications
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// Helper function to navigate from outside of React components (like notification handlers)
export function navigate(name: keyof RootStackParamList, params: any) {
  if (navigationRef.isReady()) {
    navigationRef.navigate(name, params);
  }
}

// Token cache for Clerk
const tokenCache = {
  async getToken(key: string) {
    try {
      return SecureStore.getItemAsync(key);
    } catch (err) {
      return AsyncStorage.getItem(key);
    }
  },
  async saveToken(key: string, value: string) {
    try {
      return SecureStore.setItemAsync(key, value);
    } catch (err) {
      return AsyncStorage.setItem(key, value);
    }
  },
};

// Component for initializing background services that depend on auth
function BackgroundServicesInitializer() {
  const { userId, getToken } = useAuth();
  const [permissionsVerified, setPermissionsVerified] = useState(false);
  
  // First verify permissions
  useEffect(() => {
    const checkPermissions = async () => {
      try {
        console.log('[App] Checking permissions...');
        const permissionResults = await verifyAllPermissions();
        console.log('[App] Permission results:', permissionResults);
        setPermissionsVerified(true);
        
        // On iOS, show an alert if background location is not granted
        if (Platform.OS === 'ios' && !permissionResults.backgroundLocation) {
          Alert.alert(
            'Location Permission Required',
            'TrueView needs background location access to detect when you arrive at appointments. Please open Settings and grant "Always" access to location.',
            [
              { 
                text: 'OK', 
                onPress: () => console.log('Permission alert acknowledged') 
              }
            ]
          );
        }
      } catch (error) {
        console.error('Error checking permissions:', error);
        setPermissionsVerified(true); // Continue anyway, the services will handle permission errors
      }
    };
    
    checkPermissions();
  }, []);
  
  // Check for pending notifications on app startup only
  useEffect(() => {
    if (!userId) return;
    
    const checkPendingNotifications = async () => {
      try {
        // Check for pending sales report notifications
        const pendingSalesReport = await checkPendingSalesReportNotification();
        
        if (pendingSalesReport && navigationRef.isReady()) {
          console.log('[App] Found pending sales report notification, navigating to form...');
          
          // Navigate to sales report form
          navigationRef.navigate('SalesReportForm', {
            callId: pendingSalesReport.callId,
            customerName: pendingSalesReport.customerName,
            appointmentDate: pendingSalesReport.appointmentDate,
            notificationId: pendingSalesReport.id
          });
          return; // Only handle one pending notification at a time
        }
        
        // Check for pending appointment notifications
        const pendingAppointment = await checkPendingAppointmentNotification();
        
        if (pendingAppointment && navigationRef.isReady()) {
          console.log('[App] Found pending appointment notification, navigating to appointments...');
          
          // Navigate to appointments screen
          navigationRef.navigate('MyAppointments');
        }
      } catch (error) {
        console.error('[App] Error checking pending notifications:', error);
      }
    };
    
    // Check once after navigation is ready
    const timer = setTimeout(checkPendingNotifications, 1000);
    return () => clearTimeout(timer);
  }, [userId]);
  
  // Then initialize services once permissions are checked
  useEffect(() => {
    // Only proceed if permissions have been verified
    if (!permissionsVerified) return;
    
    const setupBackgroundServices = async () => {
      try {
        // Register for push notifications and get token
        await registerForSalesReportNotifications();
        await registerForAppointmentNotifications();
        
        // Store userId in AsyncStorage for background tasks
        if (userId) {
          console.log('[Auth] User authenticated, storing credentials for background tasks');
          await AsyncStorage.setItem('userId', userId);
          
          try {
            // Also store the auth token for background tasks
            const token = await getToken();
            if (token) {
              await AsyncStorage.setItem('clerk-token', token);
              console.log('[Auth] Token stored successfully');
              
              // Register Expo push token with backend
              await getAndRegisterPushToken();
            } else {
              console.warn('[Auth] Failed to get token');
            }
          } catch (tokenError) {
            console.error('[Auth] Error getting token:', tokenError);
          }
          
          // Initialize location tracking and geofencing only after auth is set up
          await initializeLocationTracking();
          
          // Initialize notification action handling
          initializeNotificationActions();
          
          console.log('Background services initialized successfully');
        } else {
          console.warn('[Auth] No userId available, skipping background services initialization');
        }
      } catch (error) {
        console.error('Error initializing background services:', error);
      }
    };
    
    setupBackgroundServices();
    
    // Cleanup on unmount (app closure)
    return () => {
      cleanupNotificationActions();
    };
  }, [userId, getToken, permissionsVerified]);
  
  return null;
}

export default function App() {
  return (
    <ClerkProvider
      publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || ''}
      tokenCache={tokenCache}
    >
      <SafeAreaProvider>
        <NavigationContainer ref={navigationRef}>
          <BackgroundServicesInitializer />
          <RoleProvider>
            <AppNavigator />
          </RoleProvider>
          <StatusBar style="auto" />
        </NavigationContainer>
      </SafeAreaProvider>
    </ClerkProvider>
  );
}
