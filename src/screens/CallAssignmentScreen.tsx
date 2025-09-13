import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert,
  RefreshControl
} from 'react-native';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import DropDownPicker from 'react-native-dropdown-picker';
import { logError } from '../utils/errorLogger';

// Define the interfaces for our data
interface UnassignedCall {
  id: number;
  name: string;
  phone_number: string;
  quote_date: string;
  created_at: string;
}

interface SalesRep {
  id: string;
  name: string;
  email: string;
  phone_number?: string;
}

// Main component
const CallAssignmentScreen = () => {
  const { getToken } = useAuth();
  const { user } = useUser();
  const navigation = useNavigation();
  
  // State variables
  const [unassignedCalls, setUnassignedCalls] = useState<UnassignedCall[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [selectedCall, setSelectedCall] = useState<number | null>(null);
  const [selectedRep, setSelectedRep] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Dropdown state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownItems, setDropdownItems] = useState<{label: string, value: string}[]>([]);
  
  // Get company ID from user metadata
  const companyId = user?.publicMetadata?.company as string || '';
  
  // Log important configuration info
  useEffect(() => {
    const logEnvironmentInfo = async () => {
      console.log('--- Environment Information ---');
      console.log('API_BASE_URL:', process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev');
      console.log('User ID:', user?.id);
      console.log('User Email:', user?.emailAddresses?.[0]?.emailAddress);
      console.log('User Metadata:', user?.publicMetadata);
      console.log('Company ID:', companyId);
      
      // Test auth token
      try {
        const token = await getToken();
        console.log('Auth Token Available:', !!token);
        console.log('Auth Token Length:', token?.length);
      } catch (error) {
        console.error('Error getting auth token:', error);
      }
      console.log('-----------------------------');
    };
    
    logEnvironmentInfo();
  }, []);

  // Fetch unassigned calls
  const fetchUnassignedCalls = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
      const token = await getToken();
      
      if (!token) {
        throw new Error('Authentication token is missing');
      }
      
      // Get company ID from user metadata or use a test value
      // This is for debugging only - remove after confirming the issue
      const effectiveCompanyId = companyId;
      
      console.log(`Fetching unassigned calls for company ID: "${effectiveCompanyId}"`);
      console.log(`User metadata:`, user?.publicMetadata);
      
      const url = `${API_BASE_URL}/webhook/unassigned-calls?company_id=${effectiveCompanyId}`;
      console.log(`Request URL: ${url}`);
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      console.log(`Unassigned calls response status: ${response.status}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Error response body:', errorText);
        throw new Error(`Server responded with status: ${response.status} - ${errorText}`);
      }
      
      const data = await response.json();
      console.log('Unassigned calls API response:', data);
      console.log(`Received ${data.calls?.length || 0} unassigned calls`);
      
      setUnassignedCalls(data.calls || []);
    } catch (error) {
      console.error('Error fetching unassigned calls:', error);
      logError(error, 'CallAssignmentScreen.fetchUnassignedCalls');
      setError('Failed to load unassigned calls. Pull down to refresh.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };
  
  // Fetch sales reps
  const fetchSalesReps = async () => {
    try {
      const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
      const token = await getToken();
      
      if (!token) {
        throw new Error('Authentication token is missing');
      }
      
      // Get company ID from user metadata or use a test value
      // This is for debugging only - remove after confirming the issue
      const effectiveCompanyId = companyId || 'org_2YacmA11hGwHBRcD3QFMbMFuIwF'; // Hardcoded test value
      
      console.log(`Fetching sales reps for company ID: "${effectiveCompanyId}"`);
      
      const url = `${API_BASE_URL}/webhook/sales-rep?company_id=${effectiveCompanyId}`;
      console.log(`Sales Reps Request URL: ${url}`);
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      console.log(`Sales reps response status: ${response.status}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Error response body from sales rep endpoint:', errorText);
        throw new Error(`Server responded with status: ${response.status} - ${errorText}`);
      }
      
      const data = await response.json();
      console.log('Sales reps API response:', data);
      console.log(`Received ${data.reps?.length || 0} sales reps`);
      
      setSalesReps(data.reps || []);
      
      // Format sales reps for dropdown
      const formattedReps = data.reps?.map((rep: SalesRep) => ({
        label: rep.name,
        value: rep.id
      })) || [];
      
      setDropdownItems(formattedReps);
    } catch (error) {
      console.error('Error fetching sales reps:', error);
      logError(error, 'CallAssignmentScreen.fetchSalesReps');
      setError('Failed to load sales representatives.');
    }
  };
  
  // Handle assigning a call to a rep
  const handleAssignCall = async () => {
    if (!selectedCall || !selectedRep) {
      Alert.alert('Error', 'Please select both a call and a sales representative');
      return;
    }
    
    try {
      setIsLoading(true);
      
      const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
      const token = await getToken();
      
      if (!token) {
        throw new Error('Authentication token is missing');
      }
      
      console.log(`Assigning call ID: ${selectedCall} to rep ID: ${selectedRep}`);
      
      const url = `${API_BASE_URL}/webhook/sales-rep/assign-sales-rep?call_id=${selectedCall}&new_sales_rep_id=${selectedRep}`;
      console.log(`Assign Call Request URL: ${url}`);
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      console.log(`Assign call response status: ${response.status}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Error response body from assign call endpoint:', errorText);
        throw new Error(`Server responded with status: ${response.status} - ${errorText}`);
      }
      
      const responseData = await response.json();
      console.log('Assign call API response:', responseData);
      
      Alert.alert('Success', 'Call assigned successfully');
      
      // Reset selection and refresh data
      setSelectedCall(null);
      setSelectedRep('');
      await fetchUnassignedCalls();
    } catch (error) {
      console.error('Error assigning call:', error);
      logError(error, 'CallAssignmentScreen.handleAssignCall');
      Alert.alert('Error', 'Failed to assign call. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };
  
  // Refresh data
  const onRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchUnassignedCalls(), fetchSalesReps()]);
  };
  
  // Load data on initial render
  useEffect(() => {
    fetchUnassignedCalls();
    fetchSalesReps();
  }, []);
  
  // Format date for display
  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };
  
  // Render call item
  const renderCallItem = ({ item }: { item: UnassignedCall }) => {
    const isSelected = selectedCall === item.id;
    
    return (
      <TouchableOpacity
        style={[
          styles.callItem,
          isSelected && styles.selectedCallItem
        ]}
        onPress={() => setSelectedCall(item.id)}
      >
        <View style={styles.callHeader}>
          <Text style={styles.callName}>{item.name}</Text>
          <Text style={styles.callPhone}>{item.phone_number}</Text>
        </View>
        <Text style={styles.callDate}>
          Created: {formatDate(item.created_at)}
        </Text>
        {item.quote_date && (
          <Text style={styles.callDate}>
            Appointment: {formatDate(item.quote_date)}
          </Text>
        )}
        {isSelected && (
          <View style={styles.selectedIndicator}>
            <Ionicons name="checkmark-circle" size={24} color="#0066cc" />
          </View>
        )}
      </TouchableOpacity>
    );
  };
  
  // Render loading state
  if (isLoading && !isRefreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0066cc" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }
  
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Assign Calls</Text>
      
      {/* Error message */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
      
      {/* Call list */}
      <View style={styles.callListContainer}>
        <Text style={styles.sectionTitle}>Unassigned Calls</Text>
        <FlatList
          data={unassignedCalls}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderCallItem}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                No unassigned calls found.
              </Text>
            </View>
          }
          style={{ flex: dropdownOpen ? 0 : 1 }}
        />
      </View>
      
      {/* Assignment section */}
      <View style={styles.assignmentContainer}>
        <Text style={styles.sectionTitle}>Assign to Rep</Text>
        
        <View style={styles.dropdownContainer}>
          <DropDownPicker
            open={dropdownOpen}
            value={selectedRep}
            items={dropdownItems}
            setOpen={setDropdownOpen}
            setValue={setSelectedRep}
            setItems={setDropdownItems}
            placeholder="Select a sales rep"
            style={styles.dropdown}
            textStyle={styles.dropdownText}
            dropDownContainerStyle={styles.dropdownList}
            listItemLabelStyle={styles.dropdownItemLabel}
            disabled={isLoading}
            zIndex={3000}
            zIndexInverse={1000}
          />
        </View>
        
        <TouchableOpacity
          style={[
            styles.assignButton,
            (!selectedCall || !selectedRep) && styles.disabledButton
          ]}
          onPress={handleAssignCall}
          disabled={!selectedCall || !selectedRep || isLoading}
        >
          <Text style={styles.assignButtonText}>
            {isLoading ? 'Assigning...' : 'Assign Call'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f8f9fa',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 24,
    textAlign: 'center',
    color: '#333',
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
    backgroundColor: '#ffebee',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: {
    color: '#d32f2f',
    fontSize: 14,
  },
  callListContainer: {
    flex: 1,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#333',
  },
  emptyContainer: {
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  callItem: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    position: 'relative',
  },
  selectedCallItem: {
    borderColor: '#0066cc',
    borderWidth: 2,
  },
  callHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  callName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  callPhone: {
    fontSize: 16,
    color: '#666',
  },
  callDate: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  selectedIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  assignmentContainer: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  dropdownContainer: {
    marginBottom: 16,
    zIndex: 5000,
  },
  dropdown: {
    borderColor: '#ddd',
    borderRadius: 8,
    backgroundColor: 'white',
  },
  dropdownText: {
    fontSize: 16,
    color: '#333',
  },
  dropdownList: {
    borderColor: '#ddd',
    borderRadius: 8,
    backgroundColor: 'white',
  },
  dropdownItemLabel: {
    color: '#333',
  },
  assignButton: {
    backgroundColor: '#0066cc',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#b0b0b0',
  },
  assignButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default CallAssignmentScreen; 