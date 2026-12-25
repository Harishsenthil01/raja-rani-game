import { createContext, useContext, useEffect, useState } from 'react';

const Ctx = createContext(() => {});

/**
 * What lies behind a game's screens, up to the very edges of the phone, also under the notch and the
 * buttons. A screen can't paint there itself, because Android cuts every screen off at its own borders:
 * it asks for another backdrop with `useBackdrop` for as long as it is shown.
 */
export function Backdrop({ usual, children }) {
  const [asked, setAsked] = useState(null);
  return <Ctx.Provider value={setAsked}>{asked ?? usual}{children}</Ctx.Provider>;
}

/** `picture` should be the same element every time (made once, outside the component). Null asks for nothing. */
export function useBackdrop(picture) {
  const ask = useContext(Ctx);
  useEffect(() => {
    if (!picture) return undefined;
    ask(picture);
    return () => ask(null);
  }, [ask, picture]);
}
