import { useEffect, useState } from 'react';
import { Link } from '../../kit';
import { tr } from '../language';

/** "Send it again" under an email that is on its way, once a minute at most. `since`: when the last one was asked for. */
export function SendAgain({ since, onPress, disabled }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.ceil((since + 60_000 - now) / 1000);
  return <Link title={left > 0 ? tr('account.forgot.wait', { n: left }) : tr('account.forgot.again')} disabled={disabled || left > 0} onPress={onPress} />;
}
