import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { tr } from '../../platform/language';

const SHAPE = 6 / 5; // the picture on a card is a little wider than tall
const SIZES = [[840, 0.82], [840, 0.64], [720, 0.6], [600, 0.55], [480, 0.5]];

/** Bytes of a base64 string, ready to send. */
const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/**
 * Lets the player choose a picture with the phone's own picker (which needs no permission), then
 * crops it to the card's shape and shrinks it to under `maxBytes`. → { uri, bytes, type } or null.
 */
export async function pickPhoto(maxBytes) {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [6, 5], quality: 1 });
  const photo = picked.canceled ? null : picked.assets?.[0];
  if (!photo) return null;

  // Decode once so the size is that of the picture as it is shown, whichever way the camera was held.
  const whole = await ImageManipulator.manipulate(photo.uri).renderAsync();
  const { width: w, height: h } = whole;
  const cw = Math.min(w, Math.round(h * SHAPE));
  const ch = Math.min(h, Math.round(w / SHAPE));
  // Faces are usually above the middle, so more is cut from the bottom than from the top.
  const crop = { originX: Math.round((w - cw) / 2), originY: Math.round((h - ch) * 0.3), width: cw, height: ch };

  for (const [width, compress] of SIZES) {
    const job = ImageManipulator.manipulate(photo.uri).crop(crop);
    if (cw > width) job.resize({ width });
    const file = await (await job.renderAsync()).saveAsync({ compress, format: SaveFormat.JPEG, base64: true });
    if (file.base64.length * 0.75 <= maxBytes) return { uri: file.uri, bytes: bytesOf(file.base64), type: 'image/jpeg' };
  }
  throw new Error(tr('wwe.edit.photo.big'));
}
