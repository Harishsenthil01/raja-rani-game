import { useLanguage } from '../../platform/language/TranslationProvider';
import ConfigScreen from '../../components/ConfigScreen';
export default function RoomSettings() {
  useLanguage();
  return <ConfigScreen mode="room" />;
}
