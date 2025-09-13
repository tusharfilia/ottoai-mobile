import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  ScrollView, 
  TouchableOpacity,
  Switch,
  Alert,
  ActivityIndicator
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigation';
import { useSalesReports } from '../api/salesReportApi';
import { Ionicons } from '@expo/vector-icons';

// Define route params interface
interface RouteParams {
  callId: string;
  customerName: string;
  appointmentDate?: string;
  notificationId?: string;
}

const SalesReportFormScreen = () => {
  const route = useRoute();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { callId, customerName, appointmentDate, notificationId } = route.params as RouteParams;
  
  // Form state
  const [bought, setBought] = useState(false);
  const [price, setPrice] = useState('');
  const [stillDeciding, setStillDeciding] = useState(false);
  const [reasonForDeciding, setReasonForDeciding] = useState('');
  const [reasonForLostSale, setReasonForLostSale] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // API hook
  const { submitSalesReport, isLoading, error } = useSalesReports();
  
  // Handle form submission
  const handleSubmit = async () => {
    if (isSubmitting) return;
    
    try {
      setIsSubmitting(true);
      
      // Validate form
      if (!bought && !stillDeciding && !reasonForLostSale) {
        Alert.alert(
          'Missing Information', 
          'Please provide a reason for the lost sale if the customer did not buy and is not still deciding.'
        );
        setIsSubmitting(false);
        return;
      }
      
      if (bought && !price) {
        Alert.alert('Missing Information', 'Please enter the sale price.');
        setIsSubmitting(false);
        return;
      }
      
      if (stillDeciding && !reasonForDeciding) {
        Alert.alert('Missing Information', 'Please explain what the customer is considering.');
        setIsSubmitting(false);
        return;
      }
      
      // Submit the form
      const result = await submitSalesReport({
        callId,
        bought,
        priceIfBought: bought ? parseFloat(price) : undefined,
        stillDeciding,
        reasonForDeciding: stillDeciding ? reasonForDeciding : undefined,
        reasonForLostSale: !bought && !stillDeciding ? reasonForLostSale : undefined,
        notificationId
      });
      
      // Show success message
      Alert.alert(
        'Report Submitted', 
        'Thank you for submitting your sales report!',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      console.error('Error submitting sales report:', err);
      Alert.alert(
        'Submission Error',
        'There was a problem submitting your report. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };
  
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Sales Report</Text>
        <TouchableOpacity 
          style={styles.closeButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="close" size={24} color="#333" />
        </TouchableOpacity>
      </View>
      
      <View style={styles.customerInfoContainer}>
        <Text style={styles.customerName}>{customerName}</Text>
        {appointmentDate && (
          <Text style={styles.appointmentDate}>
            Appointment: {new Date(appointmentDate).toLocaleDateString()}
          </Text>
        )}
      </View>
      
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Appointment Outcome</Text>
        
        <View style={styles.switchContainer}>
          <Text style={styles.switchLabel}>Customer made a purchase</Text>
          <Switch
            value={bought}
            onValueChange={setBought}
            trackColor={{ false: '#d8d8d8', true: '#4caf50' }}
            thumbColor={bought ? '#fff' : '#f4f3f4'}
          />
        </View>
        
        {bought && (
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Purchase Amount ($)</Text>
            <TextInput
              style={styles.input}
              value={price}
              onChangeText={setPrice}
              placeholder="Enter amount"
              keyboardType="decimal-pad"
              returnKeyType="done"
            />
          </View>
        )}
        
        {!bought && (
          <>
            <View style={styles.switchContainer}>
              <Text style={styles.switchLabel}>Customer still deciding</Text>
              <Switch
                value={stillDeciding}
                onValueChange={setStillDeciding}
                trackColor={{ false: '#d8d8d8', true: '#2196f3' }}
                thumbColor={stillDeciding ? '#fff' : '#f4f3f4'}
              />
            </View>
            
            {stillDeciding && (
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>What is the customer considering?</Text>
                <TextInput
                  style={styles.textArea}
                  value={reasonForDeciding}
                  onChangeText={setReasonForDeciding}
                  placeholder="Ex: comparing quotes, needs to consult spouse..."
                  multiline
                  numberOfLines={3}
                />
              </View>
            )}
            
            {!stillDeciding && (
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Reason sale was not made</Text>
                <TextInput
                  style={styles.textArea}
                  value={reasonForLostSale}
                  onChangeText={setReasonForLostSale}
                  placeholder="Ex: budget constraints, chose competitor..."
                  multiline
                  numberOfLines={3}
                />
              </View>
            )}
          </>
        )}
      </View>
      
      <TouchableOpacity
        style={styles.submitButton}
        onPress={handleSubmit}
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.submitButtonText}>Submit Report</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 5,
  },
  customerInfoContainer: {
    padding: 16,
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  customerName: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#333',
  },
  appointmentDate: {
    fontSize: 14,
    color: '#666',
  },
  formSection: {
    backgroundColor: '#fff',
    padding: 16,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#333',
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingVertical: 8,
  },
  switchLabel: {
    fontSize: 16,
    color: '#333',
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    marginBottom: 8,
    color: '#555',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 8,
    margin: 16,
    alignItems: 'center',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default SalesReportFormScreen; 