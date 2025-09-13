import { useAuth } from '@clerk/clerk-expo';
import { useState, useEffect } from 'react';
import * as FileSystem from 'expo-file-system';

// Define recording interface
export interface Recording {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  transcript?: any;
  created_at: string;
  trigger_type: string;
  appointment_id?: string;
  error?: string;
}

// Base URL for your API
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';

/**
 * Starts a new recording session
 * 
 * @param token - Authentication token for your backend API
 * @param triggerType - Type of trigger for the recording (manual, location, time)
 * @param callId - ID of the call this recording is for
 * @returns Promise with the recording session information
 */
export const startRecordingSession = async (
  token: string,
  triggerType: string = 'manual',
  callId: string
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    console.log('[AudioAPI] Starting recording session with trigger type:', triggerType);
    console.log('[AudioAPI] Recording for call ID:', callId);
    
    // Build the URL with query parameters
    const url = new URL(`${API_BASE_URL}/mobile/audio/start-recording`);
    url.searchParams.append('trigger_type', triggerType);
    url.searchParams.append('call_id', callId);
    
    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    // Get response text first to help with debugging
    const responseText = await response.text();
    console.log('[AudioAPI] Raw response:', responseText);
    
    if (!response.ok) {
      let errorMessage = `Failed to start recording: ${response.status}`;
      try {
        const errorData = JSON.parse(responseText);
        if (typeof errorData === 'object') {
          errorMessage = errorData.detail || errorData.message || JSON.stringify(errorData);
        } else {
          errorMessage = responseText;
        }
      } catch (e) {
        errorMessage = responseText || response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }
    
    const data = JSON.parse(responseText);
    if (!data.recording_id) {
      throw new Error('No recording ID received from server');
    }
    
    console.log('[AudioAPI] Recording session started with ID:', data.recording_id);
    return data;
  } catch (error) {
    console.error('[AudioAPI] Error starting recording session:', error);
    throw error;
  }
};

/**
 * Uploads an audio file for a recording session
 * 
 * @param token - Authentication token for your backend API
 * @param recordingId - ID of the recording session
 * @param fileUri - Local URI of the audio file
 * @returns Promise with the upload status
 */
export const uploadRecording = async (
  token: string,
  recordingId: string,
  fileUri: string
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    console.log('[AudioAPI] Uploading recording with ID:', recordingId);
    
    const response = await FileSystem.uploadAsync(
      `${API_BASE_URL}/mobile/audio/upload/${recordingId}`,
      fileUri,
      {
        fieldName: 'file',
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      }
    );
    
    console.log('[AudioAPI] Upload response status:', response.status);
    
    if (response.status !== 200) {
      let errorMessage = `Error uploading recording: ${response.status}`;
      try {
        const errorData = JSON.parse(response.body);
        errorMessage = errorData.detail || errorMessage;
      } catch (e) {
        // Use the raw response body if parsing fails
        errorMessage = response.body || errorMessage;
      }
      throw new Error(errorMessage);
    }
    
    return JSON.parse(response.body);
  } catch (error) {
    console.error('[AudioAPI] Error uploading recording:', error);
    throw error;
  }
};

/**
 * Gets the status of a recording session
 * 
 * @param token - Authentication token for your backend API
 * @param recordingId - ID of the recording session
 * @returns Promise with the recording status and transcript
 */
export const getRecordingStatus = async (
  token: string,
  recordingId: string
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    console.log('[AudioAPI] Checking status for recording ID:', recordingId);
    
    const response = await fetch(`${API_BASE_URL}/mobile/audio/status/${recordingId}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    // Get response text first to help with debugging
    const responseText = await response.text();
    console.log('[AudioAPI] Status response:', responseText);
    
    if (!response.ok) {
      let errorMessage = `Failed to check recording status: ${response.status}`;
      try {
        const errorData = JSON.parse(responseText);
        if (typeof errorData === 'object') {
          errorMessage = errorData.detail || errorData.message || JSON.stringify(errorData);
        } else {
          errorMessage = responseText;
        }
      } catch (e) {
        errorMessage = responseText || response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }
    
    return JSON.parse(responseText);
  } catch (error) {
    console.error('[AudioAPI] Error checking recording status:', error);
    throw error;
  }
};

/**
 * Hook to manage audio recording functionality
 */
export const useAudio = () => {
  const { getToken } = useAuth();
  
  const startRecording = async (triggerType: string = 'manual', callId: string) => {
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      
      return await startRecordingSession(token, triggerType, callId);
    } catch (error) {
      console.error('Error starting recording:', error);
      throw error;
    }
  };
  
  const uploadAudio = async (recordingId: string, fileUri: string) => {
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      
      return await uploadRecording(token, recordingId, fileUri);
    } catch (error) {
      console.error('Error uploading audio:', error);
      throw error;
    }
  };
  
  const checkStatus = async (recordingId: string) => {
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      
      return await getRecordingStatus(token, recordingId);
    } catch (error) {
      console.error('Error checking status:', error);
      throw error;
    }
  };
  
  return { startRecording, uploadAudio, checkStatus };
}; 