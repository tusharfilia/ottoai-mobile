import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Modal } from 'react-native';
import { useAppointmentDetails, useUpdateCallStatus } from '../api/appointmentsApi';
import { useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigation';
import { Ionicons } from '@expo/vector-icons';
import { useTwilio } from '../api/twilioApi';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { checkPendingStatusUpdateReminder } from '../services/notificationActionService';
import { getUserPhoneNumber } from '../api/twilioApi';

type RouteParams = {
  appointmentId: string;
  showStatusUpdateModal?: boolean;
};

// Status options for the call
type CallStatus = 'purchased' | 'still_deciding' | 'denied';

const AppointmentDetailsScreen = () => {
  const route = useRoute();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { appointmentId, showStatusUpdateModal = false } = route.params as RouteParams;
  const { appointment, isLoading, error, refetch } = useAppointmentDetails(appointmentId);
  const { sendText: sendTwilioText, makeCall } = useTwilio();
  const [isCallLoading, setIsCallLoading] = useState(false);
  const { user } = useUser();
  const { updateCallStatus, isLoading: isUpdatingStatus } = useUpdateCallStatus();
  
  // State for the status update modal
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [latestPhone, setLatestPhone] = useState<string | null>(null);
  const { getToken } = useAuth();
  
  // Check for pending notifications on load
  useEffect(() => {
    const checkNotifications = async () => {
      const pendingReminder = await checkPendingStatusUpdateReminder();
      if (pendingReminder) {
        // Open the status update modal
        setStatusModalVisible(true);
      } else if (showStatusUpdateModal) {
        // Open if directly passed via navigation
        setStatusModalVisible(true);
      }
    };
    
    checkNotifications();
  }, [showStatusUpdateModal]);

  // Get the rep's phone from Clerk profile
  const repPhoneNumber = user?.primaryPhoneNumber?.phoneNumber || user?.phoneNumbers?.[0]?.phoneNumber;

  // Add a useEffect to check the latest phone number from the server
  useEffect(() => {
    const verifyPhoneNumber = async () => {
      if (user?.id) {
        try {
          const token = await getToken();
          if (!token) return;
          
          const serverPhone = await getUserPhoneNumber(token, user.id);
          setLatestPhone(serverPhone);
          
          // Compare with the local phone number
          const localPhone = repPhoneNumber;
          if (localPhone !== serverPhone) {
            console.log('[AppointmentDetails] Phone number mismatch:', { local: localPhone, server: serverPhone });
            setPhoneVerified(false);
          } else {
            setPhoneVerified(true);
          }
        } catch (error) {
          console.error('[AppointmentDetails] Error verifying phone number:', error);
        }
      }
    };
    
    verifyPhoneNumber();
  }, [user?.id, repPhoneNumber, getToken]);

  const handleCall = async () => {
    if (!appointment?.customer_phone) {
      Alert.alert('Error', 'No customer phone number available');
      return;
    }

    if (!repPhoneNumber) {
      Alert.alert('Error', 'Your phone number is not available. Please update your profile.');
      return;
    }
    
    // Show a message if phone numbers don't match
    if (!phoneVerified && latestPhone && latestPhone !== repPhoneNumber) {
      Alert.alert(
        'Phone Number Updated',
        `Note: Your profile shows ${repPhoneNumber} but we'll use your latest number ${latestPhone} for this call.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Continue with Call',
            onPress: () => initiateCallProcess()
          }
        ]
      );
    } else {
      initiateCallProcess();
    }
  };

  const initiateCallProcess = async () => {
    try {
      setIsCallLoading(true);
      
      // Get the company ID from the user's organization
      const companyId = user?.organizationMemberships?.[0]?.organization?.id;
      if (!companyId) {
        Alert.alert('Error', 'No company ID found');
        setIsCallLoading(false);
        return;
      }
      
      // Call the Twilio API (the updated makeCall will use the latest phone number)
      const response = await makeCall(
        repPhoneNumber || '',
        appointment.customer_phone,
        companyId,
        appointment.id
      );
      
      Alert.alert(
        'Call Initiated',
        'You will receive a call on your phone momentarily. Once you answer, we will connect you with the customer.'
      );
      
    } catch (error) {
      let errorMessage = 'Failed to initiate call';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      Alert.alert('Error', errorMessage);
    } finally {
      setIsCallLoading(false);
    }
  };

  const handleText = () => {
    if (!appointment?.customer_phone) {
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
      customerName: appointment.customer_name,
      customerPhone: appointment.customer_phone,
      callId: appointment.id,
      companyId: companyId
    });
  };

  const handleRecordAudio = () => {
    navigation.navigate('AudioRecording', { 
      callId: appointment.id, 
      customerName: appointment.customer_name 
    });
  };

  // New method to handle sales report navigation
  const handleSalesReport = () => {
    if (!appointment) return;
    
    navigation.navigate('SalesReportForm', {
      callId: appointment.id,
      customerName: appointment.customer_name,
      appointmentDate: appointment.date
    });
  };
  
  // Open the status update modal
  const handleStatusUpdate = () => {
    setStatusModalVisible(true);
  };
  
  // Handle status selection
  const handleStatusSelect = async (status: CallStatus) => {
    if (!appointment) return;
    
    try {
      // If denying, we might want a reason
      if (status === 'denied') {
        // For simplicity, using a generic reason here
        // In a real app, you might have another modal to get the reason
        setStatusReason('Customer decided not to proceed');
      }
      
      // Update the call status
      await updateCallStatus(appointment.id, status, status === 'denied' ? statusReason : undefined);
      
      // Close modal and refresh appointment details
      setStatusModalVisible(false);
      refetch();
      
      // Show success message
      Alert.alert(
        'Status Updated',
        `Appointment status has been updated to ${status.replace('_', ' ')}.`
      );
    } catch (error) {
      let errorMessage = 'Failed to update appointment status';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      Alert.alert('Error', errorMessage);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#0066cc" />
        <Text style={styles.loadingText}>Loading appointment details...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.errorText}>Error: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!appointment) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.errorText}>Appointment not found</Text>
        <TouchableOpacity 
          style={styles.retryButton} 
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.retryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return 'Date not specified';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  return (
    <>
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{appointment.title}</Text>
          <View style={[
            styles.statusBadge,
            appointment.status === 'upcoming' && styles.statusUpcoming,
            appointment.status === 'completed' && styles.statusCompleted,
            appointment.status === 'cancelled' && styles.statusCancelled,
          ]}>
            <Text style={styles.statusText}>
              {appointment.status.charAt(0).toUpperCase() + appointment.status.slice(1)}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Date & Time</Text>
          <Text style={styles.sectionContent}>{appointment.date} at {appointment.time}</Text>
          <Text style={styles.sectionContent}>Duration: {appointment.duration} minutes</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer</Text>
          <Text style={styles.sectionContent}>{appointment.customer_name}</Text>
          <Text style={styles.sectionContent}>{appointment.customer_phone}</Text>
        </View>

        {appointment.location && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Location</Text>
            <Text style={styles.sectionContent}>{appointment.location}</Text>
          </View>
        )}

        {appointment.description && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Details</Text>
            <Text style={styles.sectionContent}>{appointment.description}</Text>
          </View>
        )}

        {!phoneVerified && latestPhone && (
          <View style={styles.phoneWarning}>
            <Ionicons name="information-circle-outline" size={20} color="#ff9800" />
            <Text style={styles.phoneWarningText}>
              Note: Your profile uses {repPhoneNumber} but calls will use {latestPhone}
            </Text>
          </View>
        )}

        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={[styles.actionButton, styles.callButton]}
            onPress={handleCall}
            disabled={isCallLoading}
          >
            {isCallLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="call" size={20} color="#fff" />
                <Text style={styles.actionButtonText}>Call</Text>
              </>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.actionButton, styles.textButton]}
            onPress={handleText}
          >
            <Ionicons name="chatbubble" size={20} color="#fff" />
            <Text style={styles.actionButtonText}>Text</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.recordButton]}
            onPress={handleRecordAudio}
          >
            <Ionicons name="mic" size={20} color="#fff" />
            <Text style={styles.actionButtonText}>Record</Text>
          </TouchableOpacity>
          
          {/* New sales report button */}
          <TouchableOpacity
            style={[styles.actionButton, styles.reportButton]}
            onPress={handleSalesReport}
          >
            <Ionicons name="document-text" size={20} color="#fff" />
            <Text style={styles.actionButtonText}>Report</Text>
          </TouchableOpacity>
        </View>
        
        {/* New status update button */}
        <TouchableOpacity
          style={styles.statusUpdateButton}
          onPress={handleStatusUpdate}
        >
          <Ionicons name="checkmark-circle" size={20} color="#fff" />
          <Text style={styles.statusUpdateButtonText}>Update Status</Text>
        </TouchableOpacity>
      </ScrollView>
      
      {/* Status Update Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={statusModalVisible}
        onRequestClose={() => setStatusModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Update Appointment Status</Text>
            <Text style={styles.modalSubtitle}>
              What is the current status of this appointment?
            </Text>
            
            <TouchableOpacity
              style={[styles.statusButton, styles.purchasedButton]}
              onPress={() => handleStatusSelect('purchased')}
              disabled={isUpdatingStatus}
            >
              <Text style={styles.statusButtonText}>Purchased</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.statusButton, styles.decidingButton]}
              onPress={() => handleStatusSelect('still_deciding')}
              disabled={isUpdatingStatus}
            >
              <Text style={styles.statusButtonText}>Still Deciding</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.statusButton, styles.deniedButton]}
              onPress={() => handleStatusSelect('denied')}
              disabled={isUpdatingStatus}
            >
              <Text style={styles.statusButtonText}>Denied</Text>
            </TouchableOpacity>
            
            {isUpdatingStatus && (
              <ActivityIndicator style={styles.statusLoader} color="#0066cc" />
            )}
            
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setStatusModalVisible(false)}
              disabled={isUpdatingStatus}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
    padding: 16,
  },
  centeredContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    flex: 1,
    color: '#333',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginLeft: 10,
  },
  statusUpcoming: {
    backgroundColor: '#e3f2fd',
  },
  statusCompleted: {
    backgroundColor: '#e8f5e9',
  },
  statusCancelled: {
    backgroundColor: '#ffebee',
  },
  statusText: {
    fontWeight: '600',
  },
  section: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#0066cc',
  },
  sectionContent: {
    fontSize: 16,
    color: '#333',
    marginBottom: 4,
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 30,
    flexWrap: 'wrap',
  },
  actionButton: {
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '23%',
    marginBottom: 10,
  },
  actionButtonText: {
    color: '#fff',
    marginTop: 5,
    fontSize: 12,
  },
  callButton: {
    backgroundColor: '#4CAF50',
  },
  textButton: {
    backgroundColor: '#2196F3',
  },
  recordButton: {
    backgroundColor: '#F44336',
  },
  reportButton: {
    backgroundColor: '#FF9800',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorText: {
    color: '#c62828',
    fontSize: 16,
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
  statusUpdateButton: {
    backgroundColor: '#5cb85c',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderRadius: 8,
    marginTop: 20,
    marginBottom: 30,
  },
  statusUpdateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 16,
    marginBottom: 24,
    textAlign: 'center',
    color: '#555',
  },
  statusButton: {
    width: '100%',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    alignItems: 'center',
  },
  statusButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  purchasedButton: {
    backgroundColor: '#5cb85c',
  },
  decidingButton: {
    backgroundColor: '#f0ad4e',
  },
  deniedButton: {
    backgroundColor: '#d9534f',
  },
  cancelButton: {
    marginTop: 12,
    padding: 16,
  },
  cancelButtonText: {
    color: '#777',
    fontSize: 16,
  },
  statusLoader: {
    marginVertical: 16,
  },
  phoneWarning: {
    backgroundColor: '#fff3e0',
    borderRadius: 8,
    padding: 12,
    marginVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  phoneWarningText: {
    flex: 1,
    marginLeft: 8,
    color: '#e65100',
    fontSize: 14,
  },
});

export default AppointmentDetailsScreen; 