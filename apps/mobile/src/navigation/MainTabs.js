import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { getLastSeenNoticeAt } from '../auth/storage';
import { MyQrModal } from '../components/MyQrModal';
import { HomeScreen } from '../screens/shared/HomeScreen';
import { NoticeBoardScreen } from '../screens/shared/NoticeBoardScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { StudentProgressScreen } from '../screens/student/StudentProgressScreen';
import { TeacherMarksScreen } from '../screens/teacher/TeacherMarksScreen';
import { colors, fonts, radii } from '../theme';

const Tab = createBottomTabNavigator();

function EmptyQrTab() {
  return null;
}

export function MainTabs() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';
  const [qrOpen, setQrOpen] = useState(false);

  const homeQuery = useQuery({
    queryKey: ['me-home'],
    queryFn: () => apiRequest('/me/home'),
  });

  const lastSeenQuery = useQuery({
    queryKey: ['last-seen-notice'],
    queryFn: () => getLastSeenNoticeAt(),
  });

  const latestNotice = homeQuery.data?.latestAnnouncementDate;
  const lastSeen = lastSeenQuery.data;
  const hasUnread = Boolean(
    latestNotice && (!lastSeen || new Date(latestNotice) > new Date(lastSeen))
  );

  const qrCode = isTeacher
    ? homeQuery.data?.employeeId || ''
    : homeQuery.data?.rollNo || user?.loginId || '';
  const qrName = homeQuery.data?.name || user?.fullName || '';

  return (
    <>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
          tabBarIcon: ({ color, size }) => {
            const icons = {
              Home: 'home',
              Progress: 'stats-chart',
              Marks: 'stats-chart',
              Notification: 'notifications',
              Profile: 'person',
            };
            return <Ionicons name={icons[route.name] || 'ellipse'} size={size} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} />

        <Tab.Screen
          name={isTeacher ? 'Marks' : 'Progress'}
          component={isTeacher ? TeacherMarksScreen : StudentProgressScreen}
        />

        <Tab.Screen
          name="QR"
          component={EmptyQrTab}
          options={{
            tabBarLabel: () => null,
            tabBarButton: () => (
              <Pressable
                onPress={() => setQrOpen(true)}
                style={styles.qrButton}
                accessibilityLabel="Open My QR"
              >
                <Ionicons name="qr-code-outline" size={28} color="#ffffff" />
              </Pressable>
            ),
          }}
        />

        <Tab.Screen
          name="Notification"
          component={NoticeBoardScreen}
          options={{
            tabBarBadge: hasUnread ? '' : undefined,
            tabBarBadgeStyle: {
              backgroundColor: colors.peach,
              minWidth: 10,
              maxHeight: 10,
              borderRadius: 5,
            },
          }}
        />

        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>

      <MyQrModal
        visible={qrOpen}
        onClose={() => setQrOpen(false)}
        code={qrCode}
        name={qrName}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    height: 68,
    backgroundColor: colors.tabBarBg,
    borderTopWidth: 0,
    paddingBottom: 8,
    paddingTop: 6,
    elevation: 8,
  },
  tabLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
  },
  qrButton: {
    top: -18,
    width: 64,
    height: 64,
    borderRadius: radii.full,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#14213d',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
