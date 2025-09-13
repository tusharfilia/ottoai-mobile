import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigation';
import { useRole } from '../auth/RoleContext';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import CalendarView from '../components/calendar/CalendarView';
import CalendarAssignmentModal from '../components/calendar/CalendarAssignmentModal';
import { useCalendarAppointments, CalendarAppointment, useAssignableReps } from '../api/calendarApi';
import { logError } from '../utils/errorLogger';

type CalendarScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const CalendarScreen = () => {
  const navigation = useNavigation<CalendarScreenNavigationProp>();
  const { userRole } = useRole();
  const { getToken } = useAuth();
  const isSalesManager = userRole === 'sales_manager';
  
  // State for date and view mode
  const [selectedDate, setSelectedDate] = useState(new Date());
  // Always use month view since view switching isn't implemented
  const viewMode = 'month';
  
  // State for assignment modal
  const [selectedAppointment, setSelectedAppointment] = useState<CalendarAppointment | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  
  // Fetch calendar data based on role
  const { 
    appointments, 
    isLoading: isLoadingAppointments, 
    error: appointmentsError,
    refetch: refetchAppointments 
  } = useCalendarAppointments(selectedDate, viewMode, isSalesManager);
  
  // Fetch representatives data for managers
  const { 
    representatives, 
    isLoading: isLoadingReps,
    refetch: refetchReps
  } = useAssignableReps();
  
  // Handle appointment selection
  const handleAppointmentPress = (appointment: CalendarAppointment) => {
    if (isSalesManager) {
      // For managers, open the assignment modal
      setSelectedAppointment(appointment);
      setIsModalVisible(true);
    } else {
      // For reps, navigate to appointment details
      navigation.navigate('AppointmentDetails', { appointmentId: appointment.id });
    }
  };
  
  // Handle assigning a representative
  const handleAssignRep = async (appointmentId: string, repId: string) => {
    if (!appointmentId || !repId) {
      Alert.alert('Error', 'Please select a representative');
      return;
    }
    
    setIsAssigning(true);
    setAssignmentError(null);
    
    try {
      const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
      const token = await getToken();
      
      if (!token) {
        throw new Error('Authentication token is missing');
      }
      
      console.log(`Assigning call ${appointmentId} to rep ${repId}`);
      
      const response = await fetch(`${API_BASE_URL}/sales-rep/assign-sales-rep?call_id=${appointmentId}&new_sales_rep_id=${repId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        }
      });
      
      console.log(`Assignment response status: ${response.status}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Error response body:', errorText);
        throw new Error(`Server responded with status: ${response.status} - ${errorText}`);
      }
      
      // Refresh the appointments after successful assignment
      refetchAppointments();
      setIsModalVisible(false);
      
      // Show success message
      Alert.alert('Success', 'Representative assigned successfully');
    } catch (error) {
      console.error('Error assigning representative:', error);
      logError(error, 'CalendarScreen.handleAssignRep');
      setAssignmentError('Failed to assign representative. Please try again.');
      Alert.alert('Error', 'Failed to assign representative. Please try again.');
    } finally {
      setIsAssigning(false);
    }
  };
  
  // Handle successful assignment
  const handleAssignmentSuccess = () => {
    refetchAppointments();
  };
  
  // Render content based on loading/error state
  if (isLoadingAppointments) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0066cc" />
        <Text style={styles.loadingText}>Loading calendar...</Text>
      </View>
    );
  }
  
  if (appointmentsError) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="alert-circle-outline" size={48} color="#ef4444" />
        <Text style={styles.errorText}>Failed to load calendar data</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={refetchAppointments}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }
  
  return (
    <View style={styles.container}>
      {/* Calendar component */}
      <CalendarView
        appointments={appointments}
        viewMode={viewMode}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        onAppointmentPress={handleAppointmentPress}
      />
      
      {/* Assignment modal for managers */}
      {isSalesManager && (
        <CalendarAssignmentModal
          visible={isModalVisible}
          appointment={selectedAppointment}
          representatives={representatives}
          isLoadingReps={isLoadingReps}
          onClose={() => setIsModalVisible(false)}
          onAssignSuccess={handleAssignmentSuccess}
          onAssign={handleAssignRep}
          isAssigning={isAssigning}
          error={assignmentError}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  errorText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: '#0066cc',
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});

export default CalendarScreen; 