import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Audio } from 'expo-av';
import { logError } from '../utils/errorLogger';
import { useAudio } from '../api/audioApi';
import { useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigation';
import { checkPendingRecordingNotification } from '../services/notificationActionService';

interface RouteParams {
  callId: string;
  customerName: string;
}

export default function AudioRecordingScreen() {
  const route = useRoute();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { callId, customerName } = route.params as RouteParams;
  
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('idle');
  const { startRecording: startRecordingSession, uploadAudio, checkStatus } = useAudio();

  useEffect(() => {
    return () => {
      if (recording) {
        recording.stopAndUnloadAsync();
      }
    };
  }, []);

  useEffect(() => {
    // Check for any pending recording notifications
    const checkForPendingRecordings = async () => {
      try {
        const pendingRecording = await checkPendingRecordingNotification();
        
        if (pendingRecording) {
          console.log('Found pending recording notification for call:', pendingRecording.callId);
          startRecording();
        }
      } catch (error) {
        console.error('Error checking for pending recordings:', error);
      }
    };
    
    checkForPendingRecordings();
  }, []);

  const startRecording = async () => {
    try {
      // Request permissions
      await Audio.requestPermissionsAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Start recording
      const { recording: audioRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(audioRecording);
      setIsRecording(true);

      // Initialize recording session on backend with call ID
      const response = await startRecordingSession('manual', callId);
      setRecordingId(response.recording_id);
    } catch (err) {
      // Ensure the error is properly stringified
      let errorMessage = 'Unknown error occurred';
      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (typeof err === 'object') {
        errorMessage = JSON.stringify(err);
      } else {
        errorMessage = String(err);
      }
      console.error('Recording error:', errorMessage);
      logError(new Error(errorMessage), 'AudioRecordingScreen.startRecording');
    }
  };

  const stopRecording = async () => {
    if (!recording || !recordingId) return;

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (!uri) throw new Error('No recording URI');

      // Upload the recording
      setStatus('uploading');
      await uploadAudio(recordingId, uri);

      setStatus('processing');
      // Poll for status
      const pollStatus = async () => {
        const statusData = await checkStatus(recordingId);
        
        if (statusData.status === 'completed') {
          setStatus('completed');
          Alert.alert('Success', 'Recording processed successfully', [
            { text: 'OK', onPress: () => navigation.goBack() }
          ]);
        } else if (statusData.status === 'error') {
          setStatus('error');
          logError(new Error('Failed to process recording'), 'AudioRecordingScreen.stopRecording');
        } else {
          setTimeout(pollStatus, 2000);
        }
      };

      pollStatus();
    } catch (err) {
      // Ensure the error is properly stringified
      let errorMessage = 'Unknown error occurred';
      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (typeof err === 'object') {
        errorMessage = JSON.stringify(err);
      } else {
        errorMessage = String(err);
      }
      console.error('Stop recording error:', errorMessage);
      logError(new Error(errorMessage), 'AudioRecordingScreen.stopRecording');
    } finally {
      setRecording(null);
      setIsRecording(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Recording for {customerName}</Text>
      <Text style={styles.subtitle}>Appointment #{callId}</Text>
      <Text style={styles.status}>Status: {status}</Text>
      
      <TouchableOpacity
        style={[styles.button, isRecording && styles.recordingButton]}
        onPress={isRecording ? stopRecording : startRecording}
      >
        <Text style={styles.buttonText}>
          {isRecording ? 'Stop Recording' : 'Start Recording'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
  },
  status: {
    fontSize: 16,
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 10,
    width: '80%',
    alignItems: 'center',
  },
  recordingButton: {
    backgroundColor: '#FF3B30',
  },
  buttonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
}); 