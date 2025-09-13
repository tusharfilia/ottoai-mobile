import { useAuth } from '@clerk/clerk-expo';
import { useState, useCallback } from 'react';
import { getMessages as twilioGetMessages, sendTwilioText as apiSendTwilioText } from './twilioApi'; // Import the actual API function
import { useUser } from '@clerk/clerk-expo';

/**
 * Sends a text message via Twilio API
 * 
 * @param token - Authentication token for your backend API
 * @param customerPhoneNumber - The customer's phone number to text
 * @param message - The message to send
 * @param companyId - The company ID for the current user (as a string)
 * @param callId - The ID of the call (as a number)
 * @returns Promise with the text message information
 */
export const sendTwilioText = async (
  token: string,
  customerPhoneNumber: string,
  message: string,
  companyId: string, // Expect companyId as string
  callId: number    // Expect callId as number
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
    const endpoint = `${API_BASE_URL}/mobile/twilio-send-text`;
    
    const requestBody = {
      customer_phone_number: customerPhoneNumber,
      message: message,
      company_id: companyId, // Send as string
      call_id: callId       // Send as number
    };

    console.log('Making Twilio text API request to:', endpoint);
    console.log('Request data:', requestBody);
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    
    console.log('Twilio text API response status:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      const errorData = tryParseJson(errorText) || { error: errorText };
      console.error('Twilio text API error response:', errorData);
      // Try to extract a more specific error message if available
      let detailMessage = `Error sending text: ${response.status}`;
      if (errorData.detail && Array.isArray(errorData.detail) && errorData.detail.length > 0) {
         detailMessage = errorData.detail.map((d: any) => d.msg).join(', ');
      } else if (errorData.detail) {
          detailMessage = errorData.detail;
      }
      throw new Error(detailMessage);
    }
    
    const responseData = await response.json();
    console.log('Twilio text API response data:', responseData);
    return responseData;
  } catch (error) {
    console.error('Error sending Twilio text:', error);
    throw error;
  }
};

/**
 * Initiates a Twilio call that connects the sales rep with the customer
 * 
 * @param token - Authentication token for your backend API
 * @param repPhoneNumber - The rep's phone number
 * @param customerPhoneNumber - The customer's phone number
 * @param companyId - The company ID for the current user
 * @param callId - The ID of the call
 * @returns Promise with the call information
 */
export const initiateCall = async (
  token: string,
  repPhoneNumber: string,
  customerPhoneNumber: string,
  companyId: string,
  callId: number // Changed callId to number for consistency
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
    const endpoint = `${API_BASE_URL}/mobile/twilio-initiate-call`;
    
    const requestBody = {
        rep_phone_number: repPhoneNumber,
        customer_phone_number: customerPhoneNumber,
        company_id: companyId, // Send as string
        call_id: callId       // Send as number
      };

    console.log('[TwilioAPI] Making call initiation request to:', endpoint);
    console.log('[TwilioAPI] Request data:', requestBody);
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    
    console.log('[TwilioAPI] Call initiation response status:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      const errorData = tryParseJson(errorText) || { error: errorText };
      console.error('[TwilioAPI] Call initiation error response:', errorData);
       let detailMessage = `Error initiating call: ${response.status}`;
      if (errorData.detail && Array.isArray(errorData.detail) && errorData.detail.length > 0) {
         detailMessage = errorData.detail.map((d: any) => d.msg).join(', ');
      } else if (errorData.detail) {
          detailMessage = errorData.detail;
      }
      throw new Error(detailMessage);
    }
    
    const responseData = await response.json();
    console.log('[TwilioAPI] Call initiation response data:', responseData);
    return responseData;
  } catch (error) {
    console.error('[TwilioAPI] Error initiating call:', error);
    throw error;
  }
};

/**
 * Fetches messages for a specific call
 * 
 * @param token - Authentication token for your backend API
 * @param callId - The ID of the call to fetch messages for
 * @returns Promise with the call details and messages
 */
export const getMessages = async (
  token: string,
  callId: number
) => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
    const endpoint = `${API_BASE_URL}/mobile/messages/${callId}`;
    
    console.log('[TwilioAPI] Fetching messages for call:', callId);
    console.log('[TwilioAPI] Using endpoint:', endpoint);
    
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    console.log('[TwilioAPI] Response status:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      const errorData = tryParseJson(errorText) || { error: errorText };
      console.error('[TwilioAPI] Error response:', errorData);
       let detailMessage = `Error fetching messages: ${response.status}`;
      if (errorData.detail && Array.isArray(errorData.detail) && errorData.detail.length > 0) {
         detailMessage = errorData.detail.map((d: any) => d.msg).join(', ');
      } else if (errorData.detail) {
          detailMessage = errorData.detail;
      }
      throw new Error(detailMessage);
    }
    
    const responseData = await response.json();
    console.log('[TwilioAPI] Raw response data:', JSON.stringify(responseData, null, 2));
    // console.log('[TwilioAPI] Messages array:', JSON.stringify(responseData.messages, null, 2)); // Redundant log
    return responseData;
  } catch (error) {
    console.error('[TwilioAPI] Error fetching messages:', error);
    throw error;
  }
};

/**
 * Fetches the user's latest phone number from the server
 * 
 * @param token - Authentication token for your backend API
 * @param userId - The user ID 
 * @returns Promise with the user's latest phone number
 */
export const getUserPhoneNumber = async (
  token: string,
  userId: string
): Promise<string> => {
  try {
    if (!token) {
      throw new Error('No authentication token available');
    }
    
    const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tv-mvp-test.fly.dev';
    const endpoint = `${API_BASE_URL}/user/phone_number/${userId}`;
    
    console.log('[TwilioAPI] Fetching latest phone number for user:', userId);
    
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      const errorData = tryParseJson(errorText) || { error: errorText };
      console.error('[TwilioAPI] Error fetching phone number:', errorData);
      throw new Error('Failed to fetch latest phone number');
    }
    
    const responseData = await response.json();
    console.log('[TwilioAPI] User phone number response:', responseData);
    
    if (!responseData.phone_number) {
      throw new Error('No phone number found for user');
    }
    
    return responseData.phone_number;
  } catch (error) {
    console.error('[TwilioAPI] Error fetching user phone number:', error);
    throw error;
  }
};

// Helper to safely parse JSON
function tryParseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

/**
 * Hook to manage Twilio interactions
 */
export const useTwilio = () => {
  const { getToken } = useAuth();
  const { user } = useUser();
  
  const sendText = useCallback(async (customerPhoneNumber: string, message: string, companyId: string, callId: string) => {
    try {
      const token = await getToken(); // Standard token request
      if (!token) {
        throw new Error('Not authenticated');
      }
      
      // Get callId and ensure it's a number
      const numericCallId = Number(callId);
      if (isNaN(numericCallId)) {
          console.error('Invalid callId provided:', callId);
          throw new Error('Invalid Call ID');
      }
      
      // Call the actual API function with correct types
      return await sendTwilioText(token, customerPhoneNumber, message, companyId, numericCallId);

    } catch (error) {
      console.error('Error sending text:', error);
      throw error;
    }
  }, [getToken]);

  const makeCall = useCallback(async (repPhoneNumber: string, customerPhoneNumber: string, companyId: string, callId: string) => {
    try {
      const token = await getToken(); // Standard token request
      if (!token) {
        throw new Error('Not authenticated');
      }

      // Get callId and ensure it's a number
      const numericCallId = Number(callId);
      if (isNaN(numericCallId)) {
          console.error('Invalid callId provided:', callId);
          throw new Error('Invalid Call ID');
      }
      
      if (!user?.id) {
        throw new Error('User ID not found');
      }

      // Get the latest phone number from the server
      console.log('[TwilioAPI] Fetching latest phone number before call');
      try {
        const latestPhoneNumber = await getUserPhoneNumber(token, user.id);
        // Use the latest phone number from the server instead of the one passed in
        console.log('[TwilioAPI] Using latest phone number from server:', latestPhoneNumber);
        return await initiateCall(token, latestPhoneNumber, customerPhoneNumber, companyId, numericCallId);
      } catch (phoneError) {
        console.warn('[TwilioAPI] Failed to get latest phone number, using provided number:', phoneError);
        // Fallback to using the provided number if there's an error
        return await initiateCall(token, repPhoneNumber, customerPhoneNumber, companyId, numericCallId);
      }
    } catch (error) {
      console.error('Error initiating call:', error);
      throw error;
    }
  }, [getToken, user?.id]);

  const fetchMessages = useCallback(async (callId: string | number) => {
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      const numericCallId = Number(callId);
      if (isNaN(numericCallId)) {
         console.error('Invalid callId provided to fetchMessages:', callId);
         throw new Error('Invalid Call ID');
      }
      return await getMessages(token, numericCallId);
    } catch (error) {
      console.error('Error fetching messages:', error);
      throw error;
    }
   }, [getToken]);
  
  return { sendText, makeCall, fetchMessages };
}; 