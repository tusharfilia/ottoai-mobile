import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StyleProp, ViewStyle, TextStyle } from 'react-native';
import { Calendar, DateData } from 'react-native-calendars';
import { MarkingProps } from 'react-native-calendars/src/calendar/day/marking';
import { format } from 'date-fns';
import { CalendarAppointment } from '../../api/calendarApi';

type CustomMarking = MarkingProps & {
  customStyles?: {
    container?: object;
    text?: object; // Keep base text style if needed, though we'll override
    assignedText?: object;
    unassignedText?: object;
  };
  assignedCount?: number;
  unassignedCount?: number;
};

type CalendarViewProps = {
  appointments: CalendarAppointment[];
  viewMode: string; // Keep for compatibility, but we'll only use month view
  selectedDate: Date;
  onDateChange: (date: Date) => void;
  onAppointmentPress: (appointment: CalendarAppointment) => void;
};

const CalendarView = ({
  appointments,
  viewMode,
  selectedDate,
  onDateChange,
  onAppointmentPress,
}: CalendarViewProps) => {

  // Transform appointments for custom calendar marking with counts
  const markedDates = useMemo(() => {
    const marked: { [key: string]: CustomMarking } = {};
    const countsByDate: { [key: string]: { assigned: number; unassigned: number } } = {};

    // First pass: count assigned/unassigned appointments per date
    appointments.forEach(appointment => {
      if (!appointment.date) return;
      const dateStr = appointment.date.split('T')[0]; // Get YYYY-MM-DD part

      if (!countsByDate[dateStr]) {
        countsByDate[dateStr] = { assigned: 0, unassigned: 0 };
      }

      if (appointment.assigned_to === "Unassigned") {
        countsByDate[dateStr].unassigned += 1;
      } else {
        countsByDate[dateStr].assigned += 1;
      }
    });

    // Second pass: construct markedDates with custom styles
    Object.keys(countsByDate).forEach(dateStr => {
      const counts = countsByDate[dateStr];
      marked[dateStr] = {
        marked: true, // Keep basic marking dot if needed, or remove if numbers are enough
        assignedCount: counts.assigned,
        unassignedCount: counts.unassigned,
        customStyles: {
          container: { // Style for the container holding the numbers
            flexDirection: 'row',
            justifyContent: 'space-around',
            alignItems: 'center',
            alignSelf: 'stretch', // Allow container to fill width if needed
            marginTop: 1, // Add slight space below the day number
            height: 14,          
          },
          // Text styles for the counts
          assignedText: {
            color: '#22c55e', // Green
            fontSize: 12,     // Made font size bigger
            fontWeight: 'bold',
          },
          unassignedText: {
            color: '#ef4444', // Red
            fontSize: 12,     // Made font size bigger
            fontWeight: 'bold',
          },
        },
      };
    });

    // Mark selected date - ensuring custom styles aren't overwritten if counts exist
    const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
    marked[selectedDateStr] = {
      ...marked[selectedDateStr], // Keep existing marking/counts if any
      selected: true,
      selectedColor: '#0066cc', // This color will be used for the border in dayComponent
    };

    return marked;
  }, [appointments, selectedDate]);

  // Get appointments for the selected day
  const selectedDayAppointments = useMemo(() => {
    return appointments.filter(appointment => {
      if (!appointment.date) return false;
      return appointment.date.split('T')[0] === format(selectedDate, 'yyyy-MM-dd');
    }).sort((a, b) => {
      // Sort by time
      return a.time?.localeCompare(b.time) || 0;
    });
  }, [appointments, selectedDate]);

  // Custom day component renderer
  const dayComponent = ({ date, state, marking }: { date?: DateData; state?: string; marking?: CustomMarking }) => {
    // Use StyleProp for better type checking
    const baseDayStyle: StyleProp<ViewStyle> = [styles.dayBase]; 
    const baseTextStyle: StyleProp<TextStyle> = [styles.dayTextBase];

    let textColor = '#000000'; // Default text color

    if (state === 'today') {
      textColor = '#0066cc';
      baseTextStyle.push({ fontWeight: 'bold' }); // Add fontWeight separately
    } else if (state === 'disabled') {
      textColor = '#cccccc';
    }

    // Apply selection styling (border instead of background)
    if (marking?.selected) {
      baseDayStyle.push({ 
        // backgroundColor: marking.selectedColor || '#0066cc', // REMOVED background
        borderRadius: 16, // Keep the circular shape
        borderWidth: 2, // Added semi-thick border
        borderColor: marking.selectedColor || '#0066cc' // Use selection color for border
      });
      // textColor = '#ffffff'; // REMOVED forcing text to white
    }

    // Apply final text color (handles default, today, and disabled states)
    baseTextStyle.push({ color: textColor });

    // Ensure counts are numbers for reliable checks and rendering
    const assignedCount = marking?.assignedCount ?? 0;
    const unassignedCount = marking?.unassignedCount ?? 0;

    return (
      <TouchableOpacity
        style={baseDayStyle}
        onPress={() => date && onDateChange(new Date(date.year, date.month - 1, date.day))}
      >
        <Text style={baseTextStyle}>{date?.day}</Text>
        {marking?.customStyles && (assignedCount > 0 || unassignedCount > 0) && (
          <View style={marking.customStyles.container}>
            {unassignedCount > 0 && (
              <Text style={marking.customStyles.unassignedText}>{unassignedCount}</Text>
            )}
            {assignedCount > 0 && (
              <Text style={marking.customStyles.assignedText}>{assignedCount}</Text>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };


  return (
    <View style={styles.container}>
      <Calendar
        current={format(selectedDate, 'yyyy-MM-dd')}
        onDayPress={(day: DateData) => {
          const selectedDate = new Date(day.year, day.month - 1, day.day);
          onDateChange(selectedDate);
        }}
        markedDates={markedDates}
        markingType="custom" // Use custom marking type
        // Provide the custom day component
        dayComponent={dayComponent}
        theme={{
          // Removed dotStyle
          selectedDayBackgroundColor: '#0066cc', // Still used for month/year selection, potentially
          selectedDayTextColor: '#ffffff',
          todayTextColor: '#0066cc',
          arrowColor: '#0066cc',
          // Ensure text sizes allow space for counts below
          textDayFontSize: 16,
          textMonthFontSize: 16,
          textDayHeaderFontSize: 14,
        }}
      />

      <View style={styles.selectedDateHeader}>
        <Text style={styles.selectedDateText}>
          {format(selectedDate, 'EEEE, MMMM d, yyyy')}
        </Text>
      </View>

      <ScrollView style={styles.appointmentsContainer}>
        {selectedDayAppointments.length === 0 ? (
          <View style={styles.noAppointments}>
            <Text style={styles.noAppointmentsText}>No appointments for this day</Text>
          </View>
        ) : (
          selectedDayAppointments.map(appointment => (
            <TouchableOpacity
              key={appointment.id}
              style={styles.appointmentCard}
              onPress={() => onAppointmentPress(appointment)}
            >
              <View style={styles.appointmentTime}>
                <Text style={styles.timeText}>{appointment.time}</Text>
                <Text style={styles.durationText}>{appointment.duration} min</Text>
              </View>

              <View style={styles.appointmentDetails}>
                <Text style={styles.appointmentTitle}>{appointment.title || 'Appointment'}</Text>
                <Text style={styles.customerName}>{appointment.customer_name}</Text>

                <View style={[
                  styles.statusIndicator,
                  appointment.assigned_to === "Unassigned" ? styles.unassignedStatus : styles.assignedStatus
                ]}>
                  <Text style={styles.statusText}>
                    {appointment.assigned_to === "Unassigned" ? "Unassigned" : `Assigned to: ${appointment.assigned_to}`}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  // Styles for custom day component
  dayBase: {
    width: 40, // Slightly wider to accommodate border comfortably
    height: 50, // Increased height to encompass day number + counts
    alignItems: 'center',
    paddingTop: 5, // Add padding to push day number down slightly from top border
    position: 'relative', // Keep for potential future use, but not strictly needed now
  },
  dayTextBase: {
    fontSize: 16,
    textAlign: 'center',
  },
  // End custom day component styles
  selectedDateHeader: {
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  selectedDateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  appointmentsContainer: {
    flex: 1,
    padding: 12,
  },
  noAppointments: {
    padding: 20,
    alignItems: 'center',
  },
  noAppointmentsText: {
    color: '#666',
    fontSize: 16,
  },
  appointmentCard: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  appointmentTime: {
    paddingRight: 16,
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
    justifyContent: 'center',
    minWidth: 75,
  },
  timeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  durationText: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  appointmentDetails: {
    flex: 1,
    paddingLeft: 16,
  },
  appointmentTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  customerName: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  statusIndicator: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignSelf: 'flex-start', // Take only needed width
  },
  assignedStatus: {
    backgroundColor: '#dcfce7', // Light green
  },
  unassignedStatus: {
    backgroundColor: '#fee2e2', // Light red
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
});

export default CalendarView; 