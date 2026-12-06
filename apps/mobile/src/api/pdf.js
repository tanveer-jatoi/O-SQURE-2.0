import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getStoredTokens } from '../auth/storage';
import { getApiUrl } from './client';

export async function downloadAndSharePdf(apiPath, filename) {
  const { accessToken } = await getStoredTokens();
  if (!accessToken) {
    throw new Error('Please log in again to download this PDF.');
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const destination = new File(Paths.cache, safeName);
  const url = `${getApiUrl()}${apiPath}`;

  const downloaded = await File.downloadFileAsync(url, destination, {
    headers: { Authorization: `Bearer ${accessToken}` },
    idempotent: true,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(downloaded.uri, {
    mimeType: 'application/pdf',
    dialogTitle: safeName,
    UTI: 'com.adobe.pdf',
  });
}
