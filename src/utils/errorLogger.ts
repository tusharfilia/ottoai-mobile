import { Alert } from 'react-native';

/**
 * Logs an error to both the console and shows an alert to the user
 * @param error - The error to log
 * @param context - Additional context about where the error occurred
 * @param showAlert - Whether to show an alert to the user (default: true)
 */
export const logError = (error: any, context: string = '', showAlert: boolean = true) => {
  // Format the error message
  const errorMessage = error instanceof Error ? error.message : String(error);
  const fullMessage = context ? `[${context}] ${errorMessage}` : errorMessage;
  
  // Create the error output string
  const errorOutput = [
    '\n=== ERROR ===',
    fullMessage,
    error instanceof Error && error.stack ? `Stack trace:\n${error.stack}` : '',
    '===========\n'
  ].filter(Boolean).join('\n');

  // Log to console.error for React Native's console
  console.error(errorOutput);
  
  // Try to write to process.stdout if available (for terminal visibility)
  try {
    if (typeof process !== 'undefined' && process.stdout) {
      process.stdout.write(errorOutput + '\n');
    }
  } catch (e) {
    // Ignore errors if process.stdout is not available
  }
  
  // Show alert to user if requested
  if (showAlert) {
    Alert.alert('Error', fullMessage);
  }
};

/**
 * Logs a warning to the console
 * @param message - The warning message
 * @param context - Additional context about where the warning occurred
 */
export const logWarning = (message: string, context: string = '') => {
  const fullMessage = context ? `[${context}] ${message}` : message;
  const warningOutput = [
    '\n=== WARNING ===',
    fullMessage,
    '=============\n'
  ].join('\n');

  // Log to console.warn for React Native's console
  console.warn(warningOutput);
  
  // Try to write to process.stdout if available (for terminal visibility)
  try {
    if (typeof process !== 'undefined' && process.stdout) {
      process.stdout.write(warningOutput + '\n');
    }
  } catch (e) {
    // Ignore errors if process.stdout is not available
  }
}; 