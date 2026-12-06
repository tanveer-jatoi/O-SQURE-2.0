import * as SecureStore from 'expo-secure-store';

const ACCESS_KEY = 'osqure_access_token';
const REFRESH_KEY = 'osqure_refresh_token';
const USER_KEY = 'osqure_user';
const NOTICE_SEEN_KEY = 'osqure_notice_seen_at';

export async function getStoredTokens() {
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
  ]);
  return { accessToken, refreshToken };
}

export async function saveTokens({ accessToken, refreshToken }) {
  const ops = [];
  if (accessToken) ops.push(SecureStore.setItemAsync(ACCESS_KEY, accessToken));
  if (refreshToken) ops.push(SecureStore.setItemAsync(REFRESH_KEY, refreshToken));
  await Promise.all(ops);
}

export async function getStoredUser() {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function saveStoredUser(user) {
  if (!user) return;
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function clearSessionStorage() {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

export async function getLastSeenNoticeAt() {
  return SecureStore.getItemAsync(NOTICE_SEEN_KEY);
}

export async function setLastSeenNoticeAt(isoString) {
  if (!isoString) return;
  await SecureStore.setItemAsync(NOTICE_SEEN_KEY, String(isoString));
}
