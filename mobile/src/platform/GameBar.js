/**
 * The title bar of every game's first screens: the way to all the games, Retro Game's name (or the title of the page),
 * how to play, and your profile. Below it each game shows its own name in its own way.
 */
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { CircleHelp } from 'lucide-react-native';
import { Avatar, Header, IconBtn } from '../kit';
import { SIZE } from '../lib/design';
import { tap } from '../lib/haptics';
import { useAuth } from '../state/auth';
import { Wordmark } from './Brand';
import DashboardButton from './DashboardButton';
import { tr } from './language';

export default function GameBar({ title, onHow }) {
  const { user } = useAuth();
  return (
    <Header
      lead={<DashboardButton />}
      title={title}
      mark={title ? undefined : <Wordmark height={21} />}
      right={(
        <>
          {onHow && <IconBtn icon={CircleHelp} label={tr('common.how')} onPress={onHow} />}
          <Pressable onPress={() => { tap(); router.push('/account'); }} hitSlop={4} accessibilityRole="button" accessibilityLabel={tr('account.profile.title')}>
            <Avatar name={user.username} photo={user.photo} size={SIZE.icon} ring />
          </Pressable>
        </>
      )}
    />
  );
}
