import * as ImagePicker from 'expo-image-picker';

/** square: телефон предложит обрезать фото до квадрата, так удобно выделить лицо. */
export async function pickPhoto(square = false): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
    allowsEditing: square,
    aspect: [1, 1],
    // iPhone хранит фото в HEIC, а сервер принимает JPG, PNG и WebP.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? null : result.assets[0].uri;
}
