import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, ActivityIndicator, ScrollView } from 'react-native';
import DropDownPicker from 'react-native-dropdown-picker';
import { CalendarAppointment } from '../../api/calendarApi';
import { Ionicons } from '@expo/vector-icons';

type CalendarAssignmentModalProps = {
  visible: boolean;
  appointment: CalendarAppointment | null;
  representatives: any[];
  isLoadingReps: boolean;
  onClose: () => void;
  onAssignSuccess: () => void;
  onAssign: (appointmentId: string, repId: string) => Promise<void>;
  isAssigning: boolean;
  error: string | null;
};

const CalendarAssignmentModal = ({
  visible,
  appointment,
  representatives,
  isLoadingReps,
  onClose,
  onAssignSuccess,
  onAssign,
  isAssigning,
  error,
}: CalendarAssignmentModalProps) => {
  const [selectedRepId, setSelectedRepId] = useState<string | null>(null);
  
  // DropDownPicker state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownItems, setDropdownItems] = useState<{label: string, value: string}[]>([]);

  // Format representatives for dropdown when they change
  useEffect(() => {
    const formattedReps = representatives.map(rep => ({
      label: rep.name,
      value: rep.id
    }));
    setDropdownItems(formattedReps);
  }, [representatives]);

  // Reset state when the modal opens with a new appointment
  useEffect(() => {
    if (visible && appointment) {
      setSelectedRepId(appointment.assigned_to_id || null);
    }
  }, [visible, appointment]);

  const handleAssignRep = async () => {
    if (!appointment || !selectedRepId) return;
    
    try {
      await onAssign(appointment.id, selectedRepId);
      onAssignSuccess();
    } catch (err) {
      console.error('Error in handleAssignRep:', err);
    }
  };

  if (!appointment) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalContainer}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Assign Representative</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>
          
          <View style={styles.appointmentDetails}>
            <Text style={styles.detailLabel}>Customer:</Text>
            <Text style={styles.detailValue}>{appointment.customer_name}</Text>
            
            <Text style={styles.detailLabel}>Date and Time:</Text>
            <Text style={styles.detailValue}>{appointment.date} at {appointment.time}</Text>
            
            <Text style={styles.detailLabel}>Duration:</Text>
            <Text style={styles.detailValue}>{appointment.duration} minutes</Text>
            
            {appointment.location && (
              <>
                <Text style={styles.detailLabel}>Location:</Text>
                <Text style={styles.detailValue}>{appointment.location}</Text>
              </>
            )}
            
            <Text style={styles.detailLabel}>Currently Assigned To:</Text>
            <Text style={styles.detailValue}>
              {appointment.assigned_to || 'Unassigned'}
            </Text>
          </View>
          
          <View style={styles.assignmentSection}>
            <Text style={styles.sectionLabel}>Select a Representative:</Text>
            
            {isLoadingReps ? (
              <ActivityIndicator size="small" color="#0066cc" />
            ) : (
              <View style={styles.dropdownContainer}>
                <DropDownPicker
                  open={dropdownOpen}
                  value={selectedRepId || ''}
                  items={dropdownItems}
                  setOpen={setDropdownOpen}
                  setValue={setSelectedRepId}
                  setItems={setDropdownItems}
                  placeholder="Select a representative"
                  style={styles.dropdown}
                  listMode="SCROLLVIEW"
                  scrollViewProps={{
                    nestedScrollEnabled: true,
                  }}
                  zIndex={3000}
                  zIndexInverse={1000}
                />
              </View>
            )}
            
            {error && (
              <Text style={styles.errorText}>{error}</Text>
            )}
          </View>
          
          <View style={styles.actionButtons}>
            <TouchableOpacity 
              style={[styles.actionButton, styles.cancelButton]}
              onPress={onClose}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[
                styles.actionButton, 
                styles.assignButton,
                (!selectedRepId || isAssigning) && styles.disabledButton
              ]}
              onPress={handleAssignRep}
              disabled={!selectedRepId || isAssigning}
            >
              {isAssigning ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.assignButtonText}>Assign</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    width: '90%',
    maxHeight: '80%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 5,
  },
  appointmentDetails: {
    marginBottom: 20,
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginTop: 8,
  },
  detailValue: {
    fontSize: 16,
    color: '#333',
    marginBottom: 4,
  },
  assignmentSection: {
    marginBottom: 20,
    zIndex: 5000, // Needed for dropdown to show properly
  },
  sectionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  dropdownContainer: {
    marginTop: 8,
    zIndex: 5000, // Needed for dropdown to show properly
  },
  dropdown: {
    borderColor: '#ccc',
    borderRadius: 8,
  },
  errorText: {
    color: '#ef4444',
    marginTop: 8,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
  },
  actionButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    minWidth: 100,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f5f5f5',
    marginRight: 12,
  },
  cancelButtonText: {
    color: '#666',
    fontWeight: '600',
  },
  assignButton: {
    backgroundColor: '#0066cc',
  },
  assignButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.6,
  },
});

export default CalendarAssignmentModal; 