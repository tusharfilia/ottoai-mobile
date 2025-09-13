import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '@clerk/clerk-expo';
import SignInScreen from '../screens/SignInScreen';
import AppointmentsScreen from '../screens/AppointmentsScreen';
import AppointmentDetailsScreen from '../screens/AppointmentDetailsScreen';
import ConversationScreen from '../screens/ConversationScreen';
import AudioRecordingScreen from '../screens/AudioRecordingScreen';
import SalesReportFormScreen from '../screens/SalesReportFormScreen';
import SettingsScreen from '../screens/SettingsScreen';
import DebugScreen from '../screens/DebugScreen';
import CallAssignmentScreen from '../screens/CallAssignmentScreen';
import CalendarScreen from '../screens/CalendarScreen';
import { View, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRole } from '../auth/RoleContext';

// Define the types for our stack navigator
export type RootStackParamList = {
  SignIn: undefined;
  Main: undefined;
  AppointmentDetails: { appointmentId: string };
  Conversation: { customerName: string; customerPhone: string; callId: string; companyId: string };
  AudioRecording: { callId: string; customerName: string };
  SalesReportForm: { callId: string; customerName: string; appointmentDate?: string; notificationId?: string };
};

// Define the types for our tab navigator
export type MainTabParamList = {
  MyAppointments: undefined;
  AudioRecording: undefined;
  CallAssignment: undefined;
  Calendar: undefined;
  Settings: undefined;
  Debug: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

// Main tab navigator that contains the bottom tabs
const MainTabNavigator = () => {
  const { userRole } = useRole();
  const isSalesManager = userRole === 'sales_manager';
  
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#0066cc',
        tabBarInactiveTintColor: '#999',
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '500',
        },
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: '#e0e0e0',
        },
        headerShown: false,
      }}
    >
      {!isSalesManager && (
        <Tab.Screen
          name="MyAppointments"
          component={AppointmentsScreen}
          options={{
            tabBarLabel: 'My Appointments',
            tabBarIcon: ({ color, size }: { color: string; size: number }) => (
              <Ionicons name="list" size={size} color={color} />
            ),
          }}
        />
      )}
      
      <Tab.Screen
        name="Calendar"
        component={CalendarScreen}
        options={{
          tabBarLabel: 'Calendar',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="calendar" size={size} color={color} />
          ),
          headerShown: true,
          headerTitle: isSalesManager ? 'Company Calendar' : 'My Calendar',
          headerStyle: {
            backgroundColor: '#0066cc',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      />
      
      {!isSalesManager && (
        <Tab.Screen
          name="AudioRecording"
          component={AudioRecordingScreen}
          options={{
            tabBarLabel: 'Record Audio',
            tabBarIcon: ({ color, size }: { color: string; size: number }) => (
              <Ionicons name="mic" size={size} color={color} />
            ),
          }}
        />
      )}
      
      {isSalesManager && (
        <Tab.Screen
          name="CallAssignment"
          component={CallAssignmentScreen}
          options={{
            tabBarLabel: 'Assign Calls',
            tabBarIcon: ({ color, size }: { color: string; size: number }) => (
              <Ionicons name="people" size={size} color={color} />
            ),
            headerShown: true,
            headerTitle: 'Call Assignment',
            headerStyle: {
              backgroundColor: '#0066cc',
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
      )}
      
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: 'Settings',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
          headerShown: true,
          headerTitle: 'Settings',
          headerStyle: {
            backgroundColor: '#0066cc',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      />
      <Tab.Screen
        name="Debug"
        component={DebugScreen}
        options={{
          tabBarLabel: 'Debug',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="code-working" size={size} color={color} />
          ),
          headerShown: true,
          headerTitle: 'Debug Tools',
          headerStyle: {
            backgroundColor: '#333',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      />
    </Tab.Navigator>
  );
};

const AppNavigator = () => {
  const { isSignedIn, isLoaded } = useAuth();
  const { userRole } = useRole();
  const isSalesManager = userRole === 'sales_manager';
  
  // Show loading state when auth is not yet loaded
  if (!isLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#0066cc" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: '#0066cc',
        },
        headerTintColor: '#fff',
        headerTitleStyle: {
          fontWeight: 'bold',
        },
      }}
    >
      {!isSignedIn ? (
        <Stack.Screen 
          name="SignIn" 
          component={SignInScreen} 
          options={{ headerShown: false }}
        />
      ) : (
        <>
          <Stack.Screen 
            name="Main" 
            component={MainTabNavigator}
            options={{ headerShown: false }} 
          />
          {!isSalesManager && (
            <>
              <Stack.Screen 
                name="AppointmentDetails" 
                component={AppointmentDetailsScreen}
                options={{ title: 'Appointment Details' }}
              />
              <Stack.Screen 
                name="AudioRecording" 
                component={AudioRecordingScreen}
                options={({ route }) => ({ 
                  title: `Recording - ${route.params.customerName}`,
                })}
              />
            </>
          )}
          <Stack.Screen 
            name="Conversation" 
            component={ConversationScreen}
            options={({ route }) => ({ 
              title: route.params.customerName,
            })}
          />
          <Stack.Screen 
            name="SalesReportForm" 
            component={SalesReportFormScreen}
            options={{
              title: 'Sales Report',
              presentation: 'modal',
            }}
          />
        </>
      )}
    </Stack.Navigator>
  );
};

export const AppNavigation = AppNavigator;
export default AppNavigator; 