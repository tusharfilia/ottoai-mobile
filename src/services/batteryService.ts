import * as Battery from 'expo-battery';
import { useEffect, useState } from 'react';

/**
 * Gets the current battery level percentage
 * @returns A number between 0-100 representing battery percentage
 */
export const getBatteryLevel = async (): Promise<number> => {
  try {
    const level = await Battery.getBatteryLevelAsync();
    // Convert from 0-1 to percentage (0-100)
    return Math.round(level * 100);
  } catch (error) {
    console.error('[BatteryService] Error getting battery level:', error);
    return 0; // Default to 0 if error
  }
};

/**
 * Checks if the device is currently charging
 * @returns True if the device is charging, false otherwise
 */
export const isCharging = async (): Promise<boolean> => {
  try {
    const state = await Battery.getBatteryStateAsync();
    return state === Battery.BatteryState.CHARGING || 
           state === Battery.BatteryState.FULL;
  } catch (error) {
    console.error('[BatteryService] Error checking charging state:', error);
    return false; // Default to not charging if error
  }
};

/**
 * Hook to track battery status in real-time
 */
export const useBatteryStatus = () => {
  const [batteryLevel, setBatteryLevel] = useState<number>(0);
  const [chargingStatus, setChargingStatus] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let batterySubscription: Battery.Subscription;
    let chargingSubscription: Battery.Subscription;
    
    const setup = async () => {
      try {
        // Get initial values
        const level = await getBatteryLevel();
        const charging = await isCharging();
        
        setBatteryLevel(level);
        setChargingStatus(charging);
        setIsLoading(false);
        
        // Subscribe to battery level changes
        batterySubscription = Battery.addBatteryLevelListener(({ batteryLevel }) => {
          setBatteryLevel(Math.round(batteryLevel * 100));
        });
        
        // Subscribe to charging state changes
        chargingSubscription = Battery.addBatteryStateListener(({ batteryState }) => {
          setChargingStatus(
            batteryState === Battery.BatteryState.CHARGING || 
            batteryState === Battery.BatteryState.FULL
          );
        });
      } catch (error) {
        console.error('[BatteryService] Error setting up battery monitoring:', error);
        setIsLoading(false);
      }
    };
    
    setup();
    
    // Clean up subscriptions
    return () => {
      if (batterySubscription) {
        batterySubscription.remove();
      }
      if (chargingSubscription) {
        chargingSubscription.remove();
      }
    };
  }, []);
  
  return { 
    batteryLevel,
    isCharging: chargingStatus,
    isLoading
  };
};

/**
 * Gets a snapshot of the current battery status
 * @returns Object with batteryLevel and isCharging properties
 */
export const getBatteryStatus = async () => {
  const [level, charging] = await Promise.all([
    getBatteryLevel(),
    isCharging()
  ]);
  
  return {
    batteryLevel: level,
    isCharging: charging
  };
}; 