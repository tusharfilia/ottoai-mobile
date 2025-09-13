import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ActivityIndicator,
  Alert
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTwilio } from '../api/twilioApi';
import { useCall } from '../api/callsApi';
import { formatDistanceToNow } from 'date-fns';
import AsyncStorage from '@react-native-async-storage/async-storage';

type MessageType = {
  id: string;
  text: string;
  timestamp: string;
  isOutbound: boolean;
  sender_type?: 'rep' | 'ai' | 'customer';
};

type RouteParams = {
  callId: string;
  customerName: string;
  customerPhone: string;
  companyId: string;
};

const ConversationScreen = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const { callId, customerName, customerPhone, companyId } = route.params as RouteParams;
  
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<MessageType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  
  const flatListRef = useRef<FlatList>(null);
  
  const { sendText } = useTwilio();
  const { getMessages } = useCall();
  
  // Set the navigation header title to customer name
  useEffect(() => {
    navigation.setOptions({
      title: customerName || 'Conversation',
    });
  }, [navigation, customerName]);
  
  // Check for and clear any pending text message notifications
  useEffect(() => {
    const checkPendingNotifications = async () => {
      try {
        // Check for any pending text message notifications
        const pendingNotificationJson = await AsyncStorage.getItem('pending_text_message_notification');
        
        if (pendingNotificationJson) {
          const pendingNotification = JSON.parse(pendingNotificationJson);
          
          // Check if this conversation matches the pending notification
          if (pendingNotification.callId === callId) {
            console.log('[ConversationScreen] Clearing pending text message notification for call:', callId);
            
            // Clear the pending notification since user is now viewing the conversation
            await AsyncStorage.removeItem('pending_text_message_notification');
          }
        }
      } catch (error) {
        console.error('[ConversationScreen] Error checking pending notifications:', error);
      }
    };
    
    checkPendingNotifications();
  }, [callId]);
  
  // Load messages on mount and when messages might have updated
  useEffect(() => {
    let mounted = true;
    console.log('[ConversationScreen] useEffect running - Setting up interval'); // Log effect setup

    const loadMessages = async () => {
      if (!mounted) {
        console.log('[ConversationScreen] loadMessages called but component unmounted');
        return; // Prevent fetching if component unmounted
      }
      console.log(`[ConversationScreen] loadMessages called for callId: ${callId}`); // Log loadMessages call
      try {
        setIsLoading(true);
        // 1. Fetch messages
        const apiResponse = await getMessages(callId); // Fetch the full response object

        if (mounted && apiResponse) { // Check if apiResponse is defined
          // Ensure apiResponse.messages is an array before mapping
          const callMessages = Array.isArray(apiResponse.messages) ? apiResponse.messages : [];

          // 2. Map over the result's 'messages' array
          const formattedMessages = callMessages.map((msg: any) => ({
            id: msg.message_sid || `msg-${Date.now()}-${Math.random()}`,
            text: msg.message,
            timestamp: msg.raw_timestamp || msg.timestamp,
            isOutbound: msg.direction === 'outbound',
            sender_type: msg.sender_type || (msg.direction === 'outbound' ? 'rep' : 'customer')
          }));
          
          setMessages(formattedMessages);
          setIsLoading(false);
          
          // Scroll to bottom on load
          setTimeout(() => {
            if (flatListRef.current && formattedMessages.length > 0) {
              flatListRef.current.scrollToEnd({ animated: true });
            }
          }, 100);
        }
      } catch (error) {
        console.error('Error loading messages:', error);
        if (mounted) {
          setIsLoading(false);
          Alert.alert('Error', 'Failed to load conversation messages');
        }
      }
    };
    
    loadMessages(); // Initial load

    // Set up a refresh interval (every 20 seconds)
    console.log('[ConversationScreen] Setting interval...');
    const intervalId = setInterval(() => {
      console.log('[ConversationScreen] Interval triggered - calling loadMessages');
      loadMessages();
    }, 20000);

    return () => {
      mounted = false;
      console.log('[ConversationScreen] useEffect cleanup - Clearing interval', intervalId); // Log cleanup
      clearInterval(intervalId);
    };
  }, [callId]);
  
  const handleSend = async () => {
    if (!message.trim()) return;
    
    const trimmedMessage = message.trim();
    setMessage('');
    
    try {
      setIsSending(true);
      
      // Optimistically add the message to the UI
      const tempMessage: MessageType = {
        id: `temp-${Date.now()}`,
        text: trimmedMessage,
        timestamp: new Date().toISOString(),
        isOutbound: true,
        sender_type: 'rep'
      };
      
      setMessages(prevMessages => [...prevMessages, tempMessage]);
      
      // Scroll to bottom
      setTimeout(() => {
        if (flatListRef.current) {
          flatListRef.current.scrollToEnd({ animated: true });
        }
      }, 50);
      
      // Send the actual message
      await sendText(customerPhone, trimmedMessage, companyId, callId);
      
      // Refresh messages to get the actual message from the server
      const apiResponse = await getMessages(callId);
      if (apiResponse && Array.isArray(apiResponse.messages)) {
         const formattedMessages = apiResponse.messages.map((msg: any) => ({
            id: msg.message_sid || `msg-${Date.now()}-${Math.random()}`,
            text: msg.message,
            timestamp: msg.raw_timestamp || msg.timestamp,
            isOutbound: msg.direction === 'outbound',
            sender_type: msg.sender_type || (msg.direction === 'outbound' ? 'rep' : 'customer')
         }));
         
         setMessages(formattedMessages);
      }
      
    } catch (error) {
      console.error('Error sending message:', error);
      Alert.alert('Error', 'Failed to send message. Please try again.');
      
      // Remove the optimistic message on error
      setMessages(prevMessages => 
        prevMessages.filter(msg => msg.id !== `temp-${Date.now()}`)
      );
      
      // Put the text back in the input
      setMessage(trimmedMessage);
    } finally {
      setIsSending(false);
    }
  };
  
  const renderMessage = ({ item }: { item: MessageType }) => {
    // Parse the date more robustly
    let messageTime: Date;
    try {
      // Try parsing as ISO timestamp
      messageTime = new Date(item.timestamp);
      // Validate the date is valid
      if (isNaN(messageTime.getTime())) {
        // Fall back to current time if parsing fails
        console.warn(`Invalid timestamp: ${item.timestamp}`);
        messageTime = new Date();
      }
    } catch (error) {
      console.warn(`Error parsing timestamp: ${item.timestamp}`, error);
      messageTime = new Date();
    }
    
    // Format the time using formatDistanceToNow
    const timeAgo = formatDistanceToNow(messageTime, { addSuffix: true });
    
    const isAI = item.sender_type === 'ai';
    const isCustomer = item.sender_type === 'customer' || !item.isOutbound;
    
    return (
      <View 
        style={[
          styles.messageContainer,
          isCustomer ? styles.inboundMessage : styles.outboundMessage,
          isAI && styles.aiMessage
        ]}
      >
        <Text style={styles.messageText}>{item.text}</Text>
        <View style={styles.messageMetadata}>
          {isAI && (
            <Text style={styles.aiIndicator}>AI</Text>
          )}
          <Text style={styles.timestamp}>{timeAgo}</Text>
        </View>
      </View>
    );
  };
  
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.customerName}>{customerName}</Text>
        <Text style={styles.phoneNumber}>{customerPhone}</Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoidingView}
      >
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0066cc" />
            <Text style={styles.loadingText}>Loading conversation...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.messagesList}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No messages yet</Text>
                <Text style={styles.emptySubtext}>Start the conversation by sending a message below</Text>
              </View>
            }
          />
        )}

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            value={message}
            onChangeText={setMessage}
            placeholder="Type a message..."
            multiline
            placeholderTextColor="#999"
          />
          <TouchableOpacity 
            style={[
              styles.sendButton,
              (!message.trim() || isSending) && styles.sendButtonDisabled
            ]}
            onPress={handleSend}
            disabled={!message.trim() || isSending}
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={20} color="white" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f0f2f5',
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  customerName: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  phoneNumber: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  messagesList: {
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  messageContainer: {
    marginVertical: 4,
    maxWidth: '80%',
    borderRadius: 16,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  inboundMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderTopLeftRadius: 4,
  },
  outboundMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#0078ff',
    borderTopRightRadius: 4,
  },
  aiMessage: {
    backgroundColor: '#6c5ce7',
  },
  messageText: {
    fontSize: 16,
    color: '#333',
  },
  messageMetadata: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 4,
  },
  timestamp: {
    fontSize: 12,
    color: '#888',
    marginLeft: 4,
  },
  aiIndicator: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#6c5ce7',
    marginRight: 6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e1e1e1',
  },
  input: {
    flex: 1,
    backgroundColor: '#f0f2f5',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 120,
  },
  sendButton: {
    backgroundColor: '#0078ff',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#b3d9ff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#999',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
});

export default ConversationScreen; 