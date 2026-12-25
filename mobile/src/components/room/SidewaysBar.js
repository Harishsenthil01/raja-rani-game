import { useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';

/** Sideways the table needs all the height there is, so the phone's status bar makes way. */
export default function SidewaysBar() {
  const { width, height } = useWindowDimensions();
  return <StatusBar style="light" hidden={width > height} />;
}
