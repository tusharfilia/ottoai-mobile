import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator, Linking, Alert, Button } from 'react-native';
import { useAppointments, Appointment } from '../api/appointmentsApi';
import { useUser } from '@clerk/clerk-expo';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigation';
import { Ionicons } from '@expo/vector-icons';
import { useTwilio } from '../api/twilioApi';
import { logError, logWarning } from '../utils/errorLogger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkPendingAppointmentNotification } from '../services/notificationActionService';

type AppointmentItemProps = {
  item: Appointment;
  onPress: (id: string) => void;
};

const AppointmentItem = ({ item, onPress }: AppointmentItemProps) => {
  const { sendText: sendTwilioText, makeCall } = useTwilio();
  const [isCallLoading, setIsCallLoading] = useState(false);
  const [isTextLoading, setIsTextLoading] = useState(false);
  const { user } = useUser();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  
  // Get the rep's phone from Clerk profile
  const repPhoneNumber = user?.primaryPhoneNumber?.phoneNumber || user?.phoneNumbers?.[0]?.phoneNumber;
  
  const handleCall = async () => {
    if (!item.customer_phone) {
      logError('No customer phone number available', 'AppointmentItem.handleCall');
      return;
    }

    if (!repPhoneNumber) {
      logError('Your phone number is not available. Please update your profile.', 'AppointmentItem.handleCall');
      return;
    }
    
    // Initiate call through Twilio
    try {
      setIsCallLoading(true);
      
      // Get the company ID from the user's organization
      const companyId = user?.organizationMemberships?.[0]?.organization?.id;
      if (!companyId) {
        logError('No company ID found', 'AppointmentItem.handleCall');
        setIsCallLoading(false);
        return;
      }
      
      // Call the Twilio API
      const response = await makeCall(
        repPhoneNumber,
        item.customer_phone,
        companyId,
        item.id
      );
      
      Alert.alert(
        'Call Initiated',
        'You will receive a call on your phone momentarily. Once you answer, we will connect you with the customer.'
      );
      
    } catch (error) {
      logError(error, 'AppointmentItem.handleCall');
    } finally {
      setIsCallLoading(false);
    }
  };

  const handleText = async () => {
    if (!item.customer_phone) {
      Alert.alert('Error', 'No customer phone number available');
      return;
    }

    // Get companyId from user's organization
    const companyId = user?.organizationMemberships?.[0]?.organization?.id;
    if (!companyId) {
      Alert.alert('Error', 'No company ID found. Please check your organization settings.');
      return;
    }

    // Navigate to conversation screen
    navigation.navigate('Conversation', {
      customerName: item.customer_name,
      customerPhone: item.customer_phone,
      callId: item.id,
      companyId: companyId
    });
  };

  const handleRecordAudio = () => {
    navigation.navigate('AudioRecording', { callId: item.id, customerName: item.customer_name });
  };

  return (
    <TouchableOpacity 
      style={styles.appointmentItem}
      onPress={() => onPress(item.id)}
    >
      <View style={styles.appointmentHeader}>
        <Text style={styles.appointmentTitle}>{item.title}</Text>
        <Text style={[
          styles.appointmentStatus,
          item.status === 'upcoming' && styles.statusUpcoming,
          item.status === 'completed' && styles.statusCompleted,
          item.status === 'cancelled' && styles.statusCancelled,
        ]}>
          {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
        </Text>
      </View>
      <Text style={styles.appointmentTime}>
        {item.date} at {item.time} • {item.duration} minutes
      </Text>
      <Text style={styles.customerInfo}>
        {item.customer_name} • {item.customer_phone}
      </Text>
      {item.location && (
        <Text style={styles.appointmentLocation}>📍 {item.location}</Text>
      )}
      
      <View style={styles.appointmentActions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.callButton]}
          onPress={handleCall}
          disabled={isCallLoading}
        >
          {isCallLoading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="call" size={18} color="#fff" />
              <Text style={styles.actionButtonText}>Call</Text>
            </>
          )}
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.actionButton, styles.textButton]}
          onPress={handleText}
          disabled={isTextLoading}
        >
          {isTextLoading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="chatbubble" size={18} color="#fff" />
              <Text style={styles.actionButtonText}>Text</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.recordButton]}
          onPress={handleRecordAudio}
        >
          <Ionicons name="mic" size={18} color="#fff" />
          <Text style={styles.actionButtonText}>Record</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
};

const AppointmentsScreen = () => {
  const [showPast, setShowPast] = useState(false);
  const { appointments, isLoading, error, refetch } = useAppointments(showPast);
  const { user } = useUser();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  
  const [refreshing, setRefreshing] = useState(false);
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);
  const [newAppointmentNotification, setNewAppointmentNotification] = useState<any>(null);
  
  // Check for pending appointment notifications when the screen mounts
  useEffect(() => {
    const checkForNotifications = async () => {
      try {
        const pendingNotification = await checkPendingAppointmentNotification();
        if (pendingNotification) {
          setNewAppointmentNotification(pendingNotification);
          // Refresh appointments list to show the new appointment
          refetch();
          
          // Show an alert about the new appointment
          const customerName = pendingNotification.customerName || 'Customer';
          const address = pendingNotification.address || 'No address provided';
          Alert.alert(
            'New Appointment',
            `You have been assigned a new appointment with ${customerName} at ${address}.`,
            [
              { 
                text: 'OK', 
                onPress: () => setNewAppointmentNotification(null) 
              }
            ]
          );
        }
      } catch (error) {
        logError(error, 'AppointmentsScreen.checkForNotifications');
      }
    };
    
    checkForNotifications();
  }, [refetch]);
  
  // Check if the API is available using a simple health check
  useEffect(() => {
    const checkApiAvailability = async () => {
      try {
        const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
        const response = await fetch(`${API_BASE_URL}/health`);
        setApiAvailable(response.ok);
      } catch (error) {
        logError(error, 'AppointmentsScreen.checkApiAvailability');
        setApiAvailable(false);
      }
    };
    
    checkApiAvailability();
  }, []);

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    await refetch();
    // Also check API availability when refreshing
    try {
      const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
      const response = await fetch(`${API_BASE_URL}/health`);
      setApiAvailable(response.ok);
    } catch (error) {
      logError(error, 'AppointmentsScreen.onRefresh');
      setApiAvailable(false);
    }
    setRefreshing(false);
  }, [refetch]);

  const handleAppointmentPress = (id: string) => {
    // Navigate to the appointment details screen
    navigation.navigate('AppointmentDetails', { appointmentId: id });
  };

  if (isLoading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0066cc" />
        <Text style={styles.loadingText}>Loading your appointments...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.filterContainer}>
        <Text style={styles.sectionTitle}>
          {showPast ? 'Past Appointments' : 'Upcoming Appointments'}
        </Text>
        <TouchableOpacity
          style={styles.toggleButton}
          onPress={() => setShowPast(!showPast)}
        >
          <Text style={styles.toggleButtonText}>
            {showPast ? 'Show Upcoming' : 'Show Past'}
          </Text>
        </TouchableOpacity>
      </View>
      
      {!apiAvailable && apiAvailable !== null && (
        <View style={styles.apiWarning}>
          <Text style={styles.apiWarningText}>
            The messaging service is currently unavailable. The API server may be offline.
          </Text>
        </View>
      )}

      {error ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Error: {error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={refetch}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={appointments}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <AppointmentItem 
              item={item} 
              onPress={handleAppointmentPress}
            />
          )}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                You have no {showPast ? 'past' : 'upcoming'} appointments.
              </Text>
            </View>
          }
          style={styles.list}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
    padding: 16,
    paddingTop: 40,
  },
  filterContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 10,
  },
  toggleButton: {
    backgroundColor: '#0066cc',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 5,
  },
  toggleButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#333',
  },
  list: {
    flex: 1,
  },
  appointmentItem: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  appointmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  appointmentTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  appointmentStatus: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusUpcoming: {
    backgroundColor: '#e3f2fd',
    color: '#0066cc',
  },
  statusCompleted: {
    backgroundColor: '#e8f5e9',
    color: '#2e7d32',
  },
  statusCancelled: {
    backgroundColor: '#ffebee',
    color: '#c62828',
  },
  appointmentTime: {
    fontSize: 16,
    color: '#666',
    marginBottom: 6,
  },
  customerInfo: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 6,
  },
  appointmentLocation: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  appointmentActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    gap: 6,
  },
  callButton: {
    backgroundColor: '#0066cc',
  },
  textButton: {
    backgroundColor: '#4CAF50',
  },
  recordButton: {
    backgroundColor: '#9C27B0',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: '#c62828',
    marginBottom: 16,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#0066cc',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 5,
  },
  retryButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  apiWarning: {
    backgroundColor: '#fff3e0',
    padding: 10,
    borderRadius: 5,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#ff9800',
  },
  apiWarningText: {
    color: '#e65100',
    fontSize: 14,
  },
})

export default AppointmentsScreen; 