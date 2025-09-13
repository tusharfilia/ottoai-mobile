import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { logActiveGeofences, checkCurrentLocationAgainstGeofences } from '../services/locationService';
import { logError } from '../utils/errorLogger';

const DebugScreen = () => {
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  // Check API status on component mount
  useEffect(() => {
    checkApiAvailability();
  }, []);

  const checkApiAvailability = async () => {
    try {
      setIsChecking(true);
      const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
      const response = await fetch(`${API_BASE_URL}/health`);
      setApiAvailable(response.ok);
    } catch (error) {
      logError(error, 'DebugScreen.checkApiAvailability');
      setApiAvailable(false);
    } finally {
      setIsChecking(false);
    }
  };

  const handleLogGeofences = () => {
    Alert.alert(
      "Debug Geofences",
      "Check console logs to see detailed information about active geofences",
      [{ text: "OK" }]
    );
    logActiveGeofences();
  };

  const handleCheckLocation = () => {
    Alert.alert(
      "Check Current Location",
      "Checking if your current location is inside any geofences. See console for details.",
      [{ text: "OK" }]
    );
    checkCurrentLocationAgainstGeofences();
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.headerContainer}>
        <Text style={styles.headerTitle}>Developer Debug Tools</Text>
        <Text style={styles.headerSubtitle}>Use these tools for debugging and testing</Text>
      </View>

      {/* API Status Section */}
      <View style={styles.apiStatusSection}>
        <View style={styles.apiStatusHeader}>
          <Text style={styles.apiStatusTitle}>API Status</Text>
          <TouchableOpacity 
            style={styles.refreshButton}
            onPress={checkApiAvailability}
            disabled={isChecking}
          >
            {isChecking ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="refresh" size={16} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
        <View style={styles.apiStatusIndicator}>
          <Text style={styles.apiStatusLabel}>Backend API: </Text>
          {apiAvailable === null ? (
            <Text style={styles.apiStatusChecking}>Checking...</Text>
          ) : apiAvailable ? (
            <View style={styles.apiStatusRow}>
              <View style={styles.statusDot} />
              <Text style={styles.apiStatusOnline}>Online</Text>
            </View>
          ) : (
            <View style={styles.apiStatusRow}>
              <View style={[styles.statusDot, styles.statusDotOffline]} />
              <Text style={styles.apiStatusOffline}>Offline</Text>
            </View>
          )}
        </View>
      </View>

      {/* Location Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Location Debugging</Text>
        
        <TouchableOpacity 
          style={styles.debugButton}
          onPress={handleLogGeofences}
        >
          <Ionicons name="location" size={24} color="#FFFFFF" />
          <Text style={styles.debugButtonText}>Debug Geofences</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.debugButton, styles.checkLocationButton]}
          onPress={handleCheckLocation}
        >
          <Ionicons name="navigate" size={24} color="#FFFFFF" />
          <Text style={styles.debugButtonText}>Check Location vs Geofences</Text>
        </TouchableOpacity>
      </View>

      {/* API Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>API Debugging</Text>
        
        <TouchableOpacity 
          style={[styles.debugButton, styles.apiDebugButton]}
          onPress={() => {
            Alert.alert(
              "API Connection Test",
              "Testing connection to backend APIs. Check console for details.",
              [{ text: "OK" }]
            );
            // Add API testing here if needed
            console.log("[Debug] Testing API connections");
            checkApiAvailability();
          }}
        >
          <Ionicons name="server-outline" size={24} color="#FFFFFF" />
          <Text style={styles.debugButtonText}>Test API Connection</Text>
        </TouchableOpacity>
      </View>

      {/* App Info Section */}
      <View style={styles.infoSection}>
        <Text style={styles.infoItem}>
          <Text style={styles.infoLabel}>App Version: </Text>
          <Text>1.0.0</Text>
        </Text>
        <Text style={styles.infoItem}>
          <Text style={styles.infoLabel}>Environment: </Text>
          <Text>{__DEV__ ? 'Development' : 'Production'}</Text>
        </Text>
        <Text style={styles.infoItem}>
          <Text style={styles.infoLabel}>API URL: </Text>
          <Text>{process.env.EXPO_PUBLIC_API_URL || 'Not configured'}</Text>
        </Text>
      </View>

      <Text style={styles.disclaimer}>
        These tools are for development purposes only and should not be used in production.
      </Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  headerContainer: {
    backgroundColor: '#333',
    padding: 20,
    paddingTop: 50,
    paddingBottom: 30,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#ccc',
  },
  section: {
    backgroundColor: '#fff',
    marginTop: 20,
    marginHorizontal: 16,
    borderRadius: 10,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  apiStatusSection: {
    backgroundColor: '#fff',
    marginTop: 20,
    marginHorizontal: 16,
    borderRadius: 10,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  apiStatusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  apiStatusTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  refreshButton: {
    backgroundColor: '#0066cc',
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  apiStatusIndicator: {
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
  },
  apiStatusLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  apiStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4caf50',
    marginRight: 6,
  },
  statusDotOffline: {
    backgroundColor: '#f44336',
  },
  apiStatusChecking: {
    fontSize: 14,
    color: '#888',
    fontStyle: 'italic',
  },
  apiStatusOnline: {
    fontSize: 14,
    color: '#4caf50',
    fontWeight: 'bold',
  },
  apiStatusOffline: {
    fontSize: 14,
    color: '#f44336',
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#333',
  },
  debugButton: {
    backgroundColor: '#333',
    padding: 16,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  checkLocationButton: {
    backgroundColor: '#2a6f41',
  },
  apiDebugButton: {
    backgroundColor: '#0066cc',
  },
  debugButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
    marginLeft: 10,
  },
  infoSection: {
    backgroundColor: '#fff',
    marginTop: 20,
    marginHorizontal: 16,
    borderRadius: 10,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  infoItem: {
    fontSize: 14,
    marginBottom: 8,
    color: '#333',
  },
  infoLabel: {
    fontWeight: 'bold',
  },
  disclaimer: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 30,
    marginHorizontal: 16,
  }
});

export default DebugScreen; 