import { useLanguage } from '../../platform/language/TranslationProvider';
import ConfigScreen from '../../components/ConfigScreen';
export default function Create() {
  useLanguage();
  return <ConfigScreen mode="draft" />;
}
