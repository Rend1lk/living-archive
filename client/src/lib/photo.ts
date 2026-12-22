import * as ImagePicker from 'expo-image-picker';

export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
    // iPhone хранит фото в HEIC, а сервер принимает JPG, PNG и WebP.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? null : result.assets[0].uri;
}
