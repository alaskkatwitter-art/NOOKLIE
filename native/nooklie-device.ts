import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

type NooklieDevice = {
  hasSession: () => Promise<boolean>;
  scheduleNotices: () => Promise<void>;
  clearNotices: () => Promise<void>;
  takeNoticePath: () => Promise<string | null>;
  saveImage: (url: string) => Promise<boolean>;
};

export const nooklieDevice = requireOptionalNativeModule<NooklieDevice>('NooklieDevice');

export async function enableDeviceNotices() {
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (!await PermissionsAndroid.check(permission)) {
      const result = await PermissionsAndroid.request(permission);
      if (result !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
  }
  await nooklieDevice?.scheduleNotices();
}

export async function saveDeviceImage(url: string) {
  if (!nooklieDevice) throw new Error('O salvamento está disponível no APK Android.');
  if (Platform.OS === 'android' && Platform.Version < 29) {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE);
    if (result !== PermissionsAndroid.RESULTS.GRANTED) throw new Error('Permita o acesso às imagens para salvar a publicação.');
  }
  return nooklieDevice.saveImage(url);
}
