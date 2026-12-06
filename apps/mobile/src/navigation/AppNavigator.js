import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../auth/AuthContext';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { SetNewPasswordScreen } from '../screens/auth/SetNewPasswordScreen';
import { MainTabs } from './MainTabs';
import { StudentAttendanceScreen } from '../screens/student/StudentAttendanceScreen';
import { StudentVoucherScreen } from '../screens/student/StudentVoucherScreen';
import { colors } from '../theme';

const Stack = createNativeStackNavigator();

export function AppNavigator() {
  const { user, isLoading, mustChangePassword } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : mustChangePassword ? (
          <Stack.Screen name="SetNewPassword" component={SetNewPasswordScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen name="Attendance" component={StudentAttendanceScreen} />
            <Stack.Screen name="Voucher" component={StudentVoucherScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
